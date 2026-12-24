import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  cardCobrancas,
  contas,
  linkPayments,
  notificacoes,
  paymentLinks,
  transacoes,
} from '@/db/schema';
import { setWalletSettings } from '@/services/platform-settings';
import { criarLink } from '@/services/payment-link';
import { getSaldo, getSaldoPorCarteira, creditCashIn } from '@/services/ledger';
import { setCardFeeConfig } from '@/services/card-fee';
import * as schema from '@/db/schema';
import type { AsaasCardChargeInput, AsaasCardClient } from '@/lib/payments/asaas/card';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import {
  avisarVendaCartaoAprovada,
  criarCardCheckout,
  processCardWebhook,
  sendCardDeliveryIfEnabled,
} from './card-checkout';

// card_settings/card_fee_tiers são singletons globais (id fixo), sem FK pra `users` —
// truncateAll() não os limpa (evitar TRUNCATE nessas tabelas quando testes rodam em paralelo
// contra o mesmo Postgres real causa deadlock entre workers). Testes que mutam a config
// (aqui ou em card-fee.test.ts) podem vazar valores entre arquivos; resetar via UPDATE
// idempotente (setCardFeeConfig) no beforeEach garante determinismo sem TRUNCATE.
async function resetCardFeeDefaults() {
  await setCardFeeConfig(testDb, {
    tiers: [
      { id: 'a_vista', costPercentBps: 299, costFixedCents: 49 },
      { id: 'p2_6', costPercentBps: 349, costFixedCents: 49 },
      { id: 'p7_12', costPercentBps: 399, costFixedCents: 49 },
      { id: 'p13_21', costPercentBps: 429, costFixedCents: 49 },
    ],
    marginPercentBps: 0,
    holdDays: 2,
    minAmountCents: 500,
  });
}

vi.mock('@/lib/email/send', () => ({
  sendDeliveryEmail: vi.fn().mockResolvedValue(undefined),
  sendCardSaleEmail: vi.fn().mockResolvedValue(undefined),
}));

// import pós-mock: pega a MESMA instância do vi.fn() acima (o factory do vi.mock roda
// antes deste import ser resolvido — hoisting padrão do vitest).
import { sendDeliveryEmail, sendCardSaleEmail } from '@/lib/email/send';
const sendDeliveryEmailMock = vi.mocked(sendDeliveryEmail);
const sendCardSaleEmailMock = vi.mocked(sendCardSaleEmail);

// ── fakes ───────────────────────────────────────────────────────────────────

function fakeCardClient(opts: { refuse?: boolean; status?: string; throwOnCharge?: Error } = {}): AsaasCardClient & {
  calls: AsaasCardChargeInput[];
} {
  const calls: AsaasCardChargeInput[] = [];
  let seq = 0;
  return {
    calls,
    async charge(input: AsaasCardChargeInput) {
      calls.push(input);
      if (opts.throwOnCharge) throw opts.throwOnCharge;
      if (opts.refuse || input.creditCard.number.endsWith('0002')) {
        return { ok: false as const, refusedReason: 'Transação recusada pela adquirente' };
      }
      seq += 1;
      return {
        ok: true as const,
        paymentId: `pay_card_${seq}`,
        status: opts.status ?? 'CONFIRMED',
        brand: 'VISA',
        last4: input.creditCard.number.slice(-4),
        netValueReais: null,
      };
    },
  };
}

function fakeCustomersClient(): AsaasCustomersClient {
  let seq = 0;
  return {
    async create() {
      seq += 1;
      return `cus_fake_${seq}`;
    },
    async find() {
      return null;
    },
  };
}

// ── helpers ─────────────────────────────────────────────────────────────────

async function createCardLink(
  userId: string,
  overrides: { acceptsCard?: boolean; maxInstallments?: number } = {},
) {
  const { link: l, planos } = await criarLink(testDb, {
    userId,
    title: 'Produto Cartão',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
    wallet: 'asaas',
  });
  await testDb
    .update(paymentLinks)
    .set({
      acceptsCard: overrides.acceptsCard ?? true,
      maxInstallments: overrides.maxInstallments ?? 12,
    })
    .where(eq(paymentLinks.id, l.id));
  return { ...l, planId: planos[0].id };
}

const CARD = {
  holderName: 'COMPRADOR TESTE',
  number: '4111111111111111',
  expiryMonth: '12',
  expiryYear: '2030',
  ccv: '842',
};

function baseArgs(slug: string, planId: string) {
  return {
    slug,
    planId,
    payerName: 'Comprador Teste',
    payerEmail: 'comprador@test.com',
    payerCpf: '123.456.789-09',
    postalCode: '01310100',
    addressNumber: '100',
    phone: '11999998888',
    installmentCount: 1,
    remoteIp: '203.0.113.10',
    card: CARD,
  };
}

/** Roda um checkout aprovado e retorna a cobrança criada (pra testes de webhook). */
async function approvedCheckout(status = 'CONFIRMED') {
  const { user } = await createUser({ saldo: 0 });
  const link = await createCardLink(user.id);
  const cardClient = fakeCardClient({ status });
  const res = await criarCardCheckout(testDb, cardClient, fakeCustomersClient(), baseArgs(link.slug, link.planId));
  if (!res.ok) throw new Error('checkout deveria ter sido aprovado');
  return { user, link, cardCobrancaId: res.cardCobrancaId };
}

describe('criarCardCheckout', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
    await resetCardFeeDefaults();
  });

  it('link que não aceita cartão → CARD_NOT_ACCEPTED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id, { acceptsCard: false });

    await expect(
      criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), baseArgs(link.slug, link.planId)),
    ).rejects.toMatchObject({ code: 'CARD_NOT_ACCEPTED' });
  });

  it('installmentCount acima do maxInstallments do link → INVALID_INSTALLMENTS', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id, { maxInstallments: 3 });

    await expect(
      criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
        ...baseArgs(link.slug, link.planId),
        installmentCount: 6,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INSTALLMENTS' });

    await expect(
      criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
        ...baseArgs(link.slug, link.planId),
        installmentCount: 0,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INSTALLMENTS' });
  });

  it('aprovado: card_cobranca confirmed com brand/last4, link_payment paga, usedCount incrementa e PAN/CVV não persistem', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient();

    const res = await criarCardCheckout(testDb, cardClient, fakeCustomersClient(), {
      ...baseArgs(link.slug, link.planId),
      installmentCount: 3,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('confirmed');
    // 3x > maxInstallmentsNoInterest (default 1) → repassa (cashInNet); tier p2_6 = 349bps+49.
    expect(res.valorExibicaoCents).toBe(10413);
    expect(res.installmentCount).toBe(3);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    expect(cob.status).toBe('confirmed');
    expect(cob.confirmedAt).not.toBeNull();
    expect(cob.valorCents).toBe(10413);
    expect(cob.taxaCents).toBe(413); // tier p2_6 (349bps+49) sobre payerPaysCents 10413
    expect(cob.liquidoCents).toBe(10000); // repassado: vendedor recebe o face cheio
    expect(cob.installmentCount).toBe(3);
    expect(cob.cardBrand).toBe('VISA');
    expect(cob.cardLast4).toBe('1111');
    expect(cob.asaasPaymentId).toBe('pay_card_1');
    expect(cob.payerCpfCnpj).toBe('12345678909');

    // PCI: varre a row inteira — PAN e CVV não podem estar em NENHUMA coluna
    for (const value of Object.values(cob)) {
      if (typeof value === 'string') {
        expect(value).not.toContain(CARD.number);
        expect(value).not.toBe(CARD.ccv);
      }
    }

    // charge recebeu externalReference card:<id>, remoteIp e parcelas
    expect(cardClient.calls).toHaveLength(1);
    expect(cardClient.calls[0].externalReference).toBe(`card:${cob.id}`);
    expect(cardClient.calls[0].remoteIp).toBe('203.0.113.10');
    expect(cardClient.calls[0].installmentCount).toBe(3);
    expect(cardClient.calls[0].valueReais).toBe(104.13);

    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cardCobrancaId, cob.id));
    expect(lp).toBeDefined();
    expect(lp.status).toBe('paid');
    expect(lp.grossAmountCents).toBe(10413);

    const [l] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, link.id));
    expect(l.usedCount).toBe(1);

    // crédito de saldo NÃO acontece no confirmed (só no RECEIVED)
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('recusado: retorna ok:false, card_cobranca refused com motivo, link_payment removida e usedCount não incrementa', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);

    const res = await criarCardCheckout(testDb, fakeCardClient({ refuse: true }), fakeCustomersClient(), baseArgs(link.slug, link.planId));

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.refusedReason).toBe('Transação recusada pela adquirente');

    const rows = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.userId, user.id));
    expect(rows).toHaveLength(1); // linha mantida pra auditoria/velocity
    expect(rows[0].status).toBe('refused');
    expect(rows[0].refusedReason).toBe('Transação recusada pela adquirente');

    const lps = await testDb.select().from(linkPayments).where(eq(linkPayments.paymentLinkId, link.id));
    expect(lps).toHaveLength(0);

    const [l] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, link.id));
    expect(l.usedCount).toBe(0);
  });

  it('falha de sistema no client: marca refused SYSTEM_ERROR, remove link_payment e relança', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);

    await expect(
      criarCardCheckout(
        testDb,
        fakeCardClient({ throwOnCharge: new Error('asaas indisponível') }),
        fakeCustomersClient(),
        baseArgs(link.slug, link.planId),
      ),
    ).rejects.toThrow('asaas indisponível');

    const rows = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('refused');
    expect(rows[0].refusedReason).toBe('SYSTEM_ERROR');

    const lps = await testDb.select().from(linkPayments).where(eq(linkPayments.paymentLinkId, link.id));
    expect(lps).toHaveLength(0);
  });

  it('status PENDING do provedor mantém pending; webhook CONFIRMED faz a transição (paga link, incrementa usedCount)', async () => {
    const { link, cardCobrancaId } = await approvedCheckout('PENDING');

    let [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('pending');
    let [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cardCobrancaId, cardCobrancaId));
    expect(lp.status).toBe('pending');

    const r = await processCardWebhook(testDb, {
      providerEventId: 'evt_conf_1',
      cardCobrancaId,
      event: 'CONFIRMED',
    });
    expect(r.processed).toBe(true);

    [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('confirmed');
    expect(cob.confirmedAt).not.toBeNull();
    [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cardCobrancaId, cardCobrancaId));
    expect(lp.status).toBe('paid');
    const [l] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, link.id));
    expect(l.usedCount).toBe(1);
  });

  it('à vista (<= limite sem juros) ABSORVE: comprador paga face, vendedor recebe face - taxa', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id); // fixed 10000, maxInstallments 12
    await testDb.update(paymentLinks).set({ maxInstallmentsNoInterest: 1 }).where(eq(paymentLinks.id, link.id));

    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, planId: link.planId, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 1,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    });
    expect(res.ok).toBe(true); if (!res.ok) return;
    // à vista: cost 299bps+49 => fee(10000)=ceil(10000*299/10000)+49 = 299+49 = 348
    expect(res.valorExibicaoCents).toBe(10000); // comprador paga face
    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    expect(cob.taxaCents).toBe(348);
    expect(cob.liquidoCents).toBe(10000 - 348); // vendedor absorve
  });

  it('9x (> limite sem juros) REPASSA: comprador paga face + taxa, vendedor recebe face cheio', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    await testDb.update(paymentLinks).set({ maxInstallmentsNoInterest: 6 }).where(eq(paymentLinks.id, link.id));

    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, planId: link.planId, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 9,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    });
    expect(res.ok).toBe(true); if (!res.ok) return;
    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    // 7-12x: 399bps+49. cashInNet(10000, {399,49}) => vendedor recebe >= 10000
    expect(cob.liquidoCents).toBeGreaterThanOrEqual(10000);
    expect(cob.valorCents).toBeGreaterThan(10000); // comprador paga a mais
  });

  it('rejeita base abaixo do mínimo pós-cupom', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    // cupom que zera quase tudo → base < 500. (assume helper de cupom; se não houver, ajustar min via setCardFeeConfig e usar amount baixo em link 'open')
    // Alternativa determinística: min alto via config.
    const { setCardFeeConfig } = await import('@/services/card-fee');
    await setCardFeeConfig(testDb, { tiers: [
      { id: 'a_vista', costPercentBps: 299, costFixedCents: 49 }, { id: 'p2_6', costPercentBps: 349, costFixedCents: 49 },
      { id: 'p7_12', costPercentBps: 399, costFixedCents: 49 }, { id: 'p13_21', costPercentBps: 429, costFixedCents: 49 },
    ], marginPercentBps: 0, holdDays: 2, minAmountCents: 20000 });

    await expect(criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, planId: link.planId, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 1,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    })).rejects.toMatchObject({ code: 'AMOUNT_BELOW_MIN' });
  });
});

describe('processCardWebhook — RECEIVED / chargeback / refund', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
    await resetCardFeeDefaults();
  });

  it('RECEIVED marca available_at (hold) uma única vez e NÃO credita saldo — idempotente', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();

    const r1 = await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_1',
      cardCobrancaId,
      event: 'RECEIVED',
    });
    expect(r1).toEqual({ processed: true, creditedUserId: user.id });

    // saldo NÃO muda no RECEIVED — a liberação é responsabilidade do cron (Task C2)
    expect(await getSaldo(testDb, user.id)).toBe(0);
    expect((await getSaldoPorCarteira(testDb, user.id)).asaas).toBe(0);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('received');
    expect(cob.receivedAt).not.toBeNull();
    expect(cob.availableAt).not.toBeNull();
    expect(cob.releasedAt).toBeNull();
    const firstAvailableAt = cob.availableAt!.getTime();

    // mesmo providerEventId → dedupe do evento, não reprocessa
    const dup = await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_1',
      cardCobrancaId,
      event: 'RECEIVED',
    });
    expect(dup.processed).toBe(false);

    // evento NOVO de RECEIVED (ex.: reentrega de webhook) já está 'received' → não re-marca
    // available_at nem credita de novo
    await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_2',
      cardCobrancaId,
      event: 'RECEIVED',
    });
    expect(await getSaldo(testDb, user.id)).toBe(0);
    const [cob2] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob2.availableAt!.getTime()).toBe(firstAvailableAt);

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardcob:${cardCobrancaId}`));
    expect(txs).toHaveLength(0);
  });

  it('CHARGEBACK após RECEIVED mas antes da liberação do saldo não debita nada (nunca foi creditado), marca chargeback e notifica o vendedor', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_1', cardCobrancaId, event: 'RECEIVED' });
    expect(await getSaldo(testDb, user.id)).toBe(0);

    const r = await processCardWebhook(testDb, {
      providerEventId: 'evt_cb_1',
      cardCobrancaId,
      event: 'CHARGEBACK',
    });
    expect(r.processed).toBe(true);

    // sem crédito prévio (RECEIVED não credita mais) → chargeback não tem o que reverter
    expect(await getSaldo(testDb, user.id)).toBe(0);
    expect((await getSaldoPorCarteira(testDb, user.id)).asaas).toBe(0);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('chargeback');

    const revs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardrev:${cardCobrancaId}`));
    expect(revs).toHaveLength(0);

    // O aviso ao vendedor sai como DADO no retorno; quem entrega (in-app + push) é o
    // webhook-handler, depois do commit — push é I/O externo e não pode rodar na transação.
    expect(r.aviso).toMatchObject({ userId: user.id, tipo: 'card_chargeback' });
    expect(r.aviso?.mensagem).toContain('chargeback');

    // evento NOVO de estorno não debita de novo
    await processCardWebhook(testDb, { providerEventId: 'evt_cb_2', cardCobrancaId, event: 'REFUNDED' });
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('CHARGEBACK após saldo já liberado (cron C2) e sacado pelo vendedor deixa o saldo NEGATIVO (dívida — não bloqueia)', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_1', cardCobrancaId, event: 'RECEIVED' });

    // simula a liberação feita pelo cron da Task C2 (ainda não implementado): credita o
    // líquido usando a mesma idempotencyKey `cardcob:` que o RECEIVED usava antes desta task
    const [cobBeforeRelease] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    await creditCashIn(testDb, {
      userId: user.id,
      idempotencyKey: `cardcob:${cardCobrancaId}`,
      valorBaseCents: cobBeforeRelease.valorCents,
      taxaCents: cobBeforeRelease.taxaCents,
      custoGatewayCents: cobBeforeRelease.custoGatewayCents,
      provider: 'asaas',
      contraparte: cobBeforeRelease.payerName,
      providerRef: cobBeforeRelease.asaasPaymentId ?? 'evt_recv_1',
    });
    expect(await getSaldo(testDb, user.id)).toBe(9652);

    // vendedor "sacou" tudo: zera os saldos antes do chargeback
    await testDb
      .update(contas)
      .set({ saldoDisponivelCents: 0, saldoAsaasCents: 0 })
      .where(eq(contas.userId, user.id));

    await processCardWebhook(testDb, { providerEventId: 'evt_cb_1', cardCobrancaId, event: 'CHARGEBACK' });

    expect(await getSaldo(testDb, user.id)).toBe(-9652);
    expect((await getSaldoPorCarteira(testDb, user.id)).asaas).toBe(-9652);
  });

  it('CHARGEBACK antes do RECEIVED só marca status (não debita nada)', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();

    const r = await processCardWebhook(testDb, {
      providerEventId: 'evt_cb_1',
      cardCobrancaId,
      event: 'CHARGEBACK',
    });
    expect(r.processed).toBe(true);

    expect(await getSaldo(testDb, user.id)).toBe(0);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('chargeback');

    const revs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardrev:${cardCobrancaId}`));
    expect(revs).toHaveLength(0);

    // RECEIVED tardio depois do chargeback NÃO credita
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_late', cardCobrancaId, event: 'RECEIVED' });
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  // ── regressão: corrida chargeback vs. cron de liberação (card-balance-release.ts) ──────────
  //
  // Bug corrigido: o handler de chargeback lia se já existia um crédito `cardcob:` numa
  // transação separada da do cron (liberarSaldoCartaoVencido), sem travar a linha
  // `card_cobrancas`. Se o cron claimasse+creditasse+commitasse ENTRE essa leitura e o UPDATE
  // final de status do chargeback, o chargeback terminava marcando status='chargeback' sem
  // nunca reverter o crédito que passou a existir — perda financeira silenciosa. O fix
  // adiciona `SELECT ... FOR UPDATE` na linha `card_cobrancas` como primeira leitura do ramo
  // de chargeback/estorno, serializando contra o claim do cron na mesma linha.

  it('regressão sequencial: liberação (cron) ANTES do chargeback → chargeback ainda encontra e reverte o crédito', async () => {
    // Ordenação "cron trava primeiro": não depende do novo lock (já passava antes do fix),
    // mas serve de guarda de regressão.
    const { user, cardCobrancaId } = await approvedCheckout();
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_1', cardCobrancaId, event: 'RECEIVED' });

    const [cobBeforeRelease] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    await creditCashIn(testDb, {
      userId: user.id,
      idempotencyKey: `cardcob:${cardCobrancaId}`,
      valorBaseCents: cobBeforeRelease.valorCents,
      taxaCents: cobBeforeRelease.taxaCents,
      custoGatewayCents: cobBeforeRelease.custoGatewayCents,
      provider: 'asaas',
      contraparte: cobBeforeRelease.payerName,
      providerRef: cobBeforeRelease.asaasPaymentId ?? 'evt_recv_1',
    });
    const liquido = cobBeforeRelease.liquidoCents;
    expect(await getSaldo(testDb, user.id)).toBe(liquido);

    await processCardWebhook(testDb, { providerEventId: 'evt_cb_1', cardCobrancaId, event: 'CHARGEBACK' });

    expect(await getSaldo(testDb, user.id)).toBe(0);
    const revs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardrev:${cardCobrancaId}`));
    expect(revs).toHaveLength(1);
  });

  it('corrida real (lock contention): claim+crédito do cron em transação concorrente, ainda não commitada, bloqueia o chargeback via FOR UPDATE; ao commitar, chargeback prossegue e reverte corretamente', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_1', cardCobrancaId, event: 'RECEIVED' });
    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));

    // Segunda conexão física real (testDb usa pool max:1) pra simular o cron
    // (liberarSaldoCartaoVencido) rodando concorrentemente, numa transação própria. Uma
    // TERCEIRA conexão é usada só pra monitorar pg_stat_activity — cronSql fica ocupada
    // segurando a transação aberta (sem commit) enquanto o teste espera, então uma query de
    // monitoramento na MESMA conexão (pool max:1) ficaria enfileirada atrás da transação
    // aberta e nunca retornaria (deadlock do próprio teste).
    const url = process.env.DATABASE_URL_TEST!;
    const cronSql = postgres(url, { max: 1 });
    const cronDb = drizzle(cronSql, { schema });
    const monitorSql = postgres(url, { max: 1 });

    let resolveClaimed: () => void;
    const claimed = new Promise<void>((res) => { resolveClaimed = res; });
    let resolveGate: () => void;
    const gate = new Promise<void>((res) => { resolveGate = res; });

    const cronTxPromise = cronDb.transaction(async (tx) => {
      // claim atômico (mesma condição de liberarSaldoCartaoVencido)
      const claimedRows = await tx.update(cardCobrancas)
        .set({ releasedAt: new Date() })
        .where(eq(cardCobrancas.id, cob.id))
        .returning();
      expect(claimedRows).toHaveLength(1);
      await creditCashIn(tx, {
        userId: user.id,
        idempotencyKey: `cardcob:${cob.id}`,
        valorBaseCents: cob.valorCents,
        taxaCents: cob.taxaCents,
        custoGatewayCents: cob.custoGatewayCents,
        provider: 'asaas',
        contraparte: cob.payerName,
        providerRef: cob.asaasPaymentId ?? 'evt_recv_1',
      });
      resolveClaimed();
      // Segura a transação aberta (SEM commit) até o teste liberar o gate — é essa janela
      // que deve bloquear o SELECT ... FOR UPDATE do handler de chargeback.
      await gate;
    });

    await claimed;

    const chargebackPromise = processCardWebhook(testDb, {
      providerEventId: 'evt_cb_1',
      cardCobrancaId,
      event: 'CHARGEBACK',
    });

    // Confirma via pg_stat_activity que o chargeback está genuinamente bloqueado esperando
    // o lock da linha (não é só um await qualquer) antes de liberar o gate do cron.
    let blocked = false;
    for (let i = 0; i < 40; i++) {
      const rows = await monitorSql`
        select count(*)::int as n from pg_stat_activity
        where wait_event_type = 'Lock' and state = 'active' and query ilike '%card_cobrancas%'
      `;
      if ((rows[0] as { n: number }).n > 0) { blocked = true; break; }
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(blocked).toBe(true);

    // Libera o cron: ele commita o claim+crédito. Só então o chargeback consegue o lock,
    // relê a linha, ENCONTRA o crédito recém-commitado e reverte.
    resolveGate!();
    await cronTxPromise;
    await chargebackPromise;

    await cronSql.end();
    await monitorSql.end();

    expect(await getSaldo(testDb, user.id)).toBe(0);
    const revs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardrev:${cardCobrancaId}`));
    expect(revs).toHaveLength(1);
    const [cobAfter] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cobAfter.status).toBe('chargeback');
    expect(cobAfter.releasedAt).not.toBeNull(); // claim do cron persistiu — só o crédito foi revertido
  }, 15000);
});

// ── sendCardDeliveryIfEnabled ────────────────────────────────────────────────────────
//
// Regressão pós-Task-14: a entrega digital do checkout cartão reusa sendDeliveryForLinkPayment
// (payment-link.ts), que lia hasDelivery/deliveryContent do LINK — colunas removidas do
// schema na Task 2. Estes testes provam que a entrega vem do PLANO efetivamente pago
// (linkPayments.planId → link_plans), não do link nem de outro plano do mesmo link.
describe('sendCardDeliveryIfEnabled (entrega digital cartão pós-pagamento)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
    await resetCardFeeDefaults();
    sendDeliveryEmailMock.mockClear();
  });

  it('link com 2 planos, comprador paga o plano COM entrega: envia email com o conteúdo desse plano', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Vitrine Cartão', checkoutTemplate: 'creator', emailFieldMode: 'required',
      wallet: 'asaas',
      planos: [
        { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
        { name: 'Premium', priceMode: 'fixed', amountCents: 9900, deliveryType: 'email_content', deliveryContent: 'conteúdo do Premium (cartão)' },
      ],
    });
    await testDb.update(paymentLinks).set({ acceptsCard: true, maxInstallments: 12 }).where(eq(paymentLinks.id, link.id));
    const premium = planos.find((p) => p.name === 'Premium')!;

    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      ...baseArgs(link.slug, premium.id),
      payerEmail: 'premium-cartao@example.com',
    });
    if (!res.ok) throw new Error('checkout deveria ter sido aprovado');

    await sendCardDeliveryIfEnabled(testDb, res.cardCobrancaId);

    expect(sendDeliveryEmailMock).toHaveBeenCalledTimes(1);
    expect(sendDeliveryEmailMock).toHaveBeenCalledWith(
      'premium-cartao@example.com',
      expect.objectContaining({ deliveryContent: 'conteúdo do Premium (cartão)' }),
    );
  });

  it('link com 2 planos, comprador paga o plano SEM entrega: não envia, mesmo o link tendo outro plano com entrega', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Vitrine Cartão 2', checkoutTemplate: 'creator', emailFieldMode: 'required',
      wallet: 'asaas',
      planos: [
        { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
        { name: 'Premium', priceMode: 'fixed', amountCents: 9900, deliveryType: 'email_content', deliveryContent: 'conteúdo do Premium (cartão)' },
      ],
    });
    await testDb.update(paymentLinks).set({ acceptsCard: true, maxInstallments: 12 }).where(eq(paymentLinks.id, link.id));
    const basico = planos.find((p) => p.name === 'Básico')!;

    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      ...baseArgs(link.slug, basico.id),
      payerEmail: 'basico-cartao@example.com',
    });
    if (!res.ok) throw new Error('checkout deveria ter sido aprovado');

    await sendCardDeliveryIfEnabled(testDb, res.cardCobrancaId);

    expect(sendDeliveryEmailMock).not.toHaveBeenCalled();
  });
});

/** Avisos ao vendedor. Até 2026-08-05 uma venda no cartão não notificava nada: nem in-app,
 *  nem push, nem e-mail — o vendedor só descobria abrindo /app/vendas-cartao. */
describe('avisarVendaCartaoAprovada', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
    await resetCardFeeDefaults();
    sendCardSaleEmailMock.mockClear();
  });

  it('notifica in-app e manda e-mail com o líquido e o pagador', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();
    sendCardSaleEmailMock.mockClear(); // o checkout síncrono já avisou; isolamos a chamada explícita

    await avisarVendaCartaoAprovada(testDb, cardCobrancaId);

    const notifs = await testDb.select().from(notificacoes).where(eq(notificacoes.userId, user.id));
    const n = notifs.find((x) => x.tipo === 'card_venda_aprovada');
    expect(n).toBeDefined();
    expect(n!.titulo).toBe('Venda no cartão aprovada');

    expect(sendCardSaleEmailMock).toHaveBeenCalledTimes(1);
    const [to, , args] = sendCardSaleEmailMock.mock.calls[0];
    expect(to).toBe(user.email);
    expect(args.payerName).toBeTruthy();
    expect(args.liquidoReais).toBeGreaterThan(0);
  });

  it('cobrança inexistente é no-op silencioso (não derruba webhook nem checkout)', async () => {
    await expect(
      avisarVendaCartaoAprovada(testDb, '00000000-0000-0000-0000-000000000000'),
    ).resolves.toBeUndefined();
    expect(sendCardSaleEmailMock).not.toHaveBeenCalled();
  });

  it('aprovação SÍNCRONA no checkout já avisa — sem depender do webhook', async () => {
    const { user } = await approvedCheckout();

    const notifs = await testDb.select().from(notificacoes).where(eq(notificacoes.userId, user.id));
    expect(notifs.filter((x) => x.tipo === 'card_venda_aprovada')).toHaveLength(1);
  });

  it('PAYMENT_CONFIRMED numa venda já confirmada não sinaliza segundo aviso', async () => {
    const { cardCobrancaId } = await approvedCheckout();
    // a cobrança já está 'confirmed' (aprovação síncrona) — o webhook chega depois.
    const r = await processCardWebhook(testDb, {
      providerEventId: 'evt_conf_dup',
      cardCobrancaId,
      event: 'CONFIRMED',
    });
    expect(r.processed).toBe(true);
    expect(r.vendaAprovadaId).toBeUndefined();
  });
});
