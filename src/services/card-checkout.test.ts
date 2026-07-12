import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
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
import { getSaldo, getSaldoPorCarteira } from '@/services/ledger';
import type { AsaasCardChargeInput, AsaasCardClient } from '@/lib/payments/asaas/card';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import { criarCardCheckout, processCardWebhook } from './card-checkout';

vi.mock('@/lib/email/send', () => ({
  sendDeliveryEmail: vi.fn().mockResolvedValue(undefined),
}));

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
  const l = await criarLink(testDb, {
    userId,
    title: 'Produto Cartão',
    priceMode: 'fixed',
    amountCents: 10000,
    wallet: 'asaas',
  });
  await testDb
    .update(paymentLinks)
    .set({
      acceptsCard: overrides.acceptsCard ?? true,
      maxInstallments: overrides.maxInstallments ?? 12,
    })
    .where(eq(paymentLinks.id, l.id));
  return l;
}

const CARD = {
  holderName: 'COMPRADOR TESTE',
  number: '4111111111111111',
  expiryMonth: '12',
  expiryYear: '2030',
  ccv: '842',
};

function baseArgs(slug: string) {
  return {
    slug,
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
  const res = await criarCardCheckout(testDb, cardClient, fakeCustomersClient(), baseArgs(link.slug));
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
  });

  it('link que não aceita cartão → CARD_NOT_ACCEPTED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id, { acceptsCard: false });

    await expect(
      criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), baseArgs(link.slug)),
    ).rejects.toMatchObject({ code: 'CARD_NOT_ACCEPTED' });
  });

  it('installmentCount acima do maxInstallments do link → INVALID_INSTALLMENTS', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id, { maxInstallments: 3 });

    await expect(
      criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
        ...baseArgs(link.slug),
        installmentCount: 6,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INSTALLMENTS' });

    await expect(
      criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
        ...baseArgs(link.slug),
        installmentCount: 0,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INSTALLMENTS' });
  });

  it('aprovado: card_cobranca confirmed com brand/last4, link_payment paga, usedCount incrementa e PAN/CVV não persistem', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient();

    const res = await criarCardCheckout(testDb, cardClient, fakeCustomersClient(), {
      ...baseArgs(link.slug),
      installmentCount: 3,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('confirmed');
    expect(res.valorExibicaoCents).toBe(10000);
    expect(res.installmentCount).toBe(3);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    expect(cob.status).toBe('confirmed');
    expect(cob.confirmedAt).not.toBeNull();
    expect(cob.valorCents).toBe(10000);
    expect(cob.taxaCents).toBe(250); // 2% + 50 centavos (DEFAULT_FEE_CONFIG.cashIn)
    expect(cob.liquidoCents).toBe(9750);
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
    expect(cardClient.calls[0].valueReais).toBe(100);

    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cardCobrancaId, cob.id));
    expect(lp).toBeDefined();
    expect(lp.status).toBe('paid');
    expect(lp.grossAmountCents).toBe(10000);

    const [l] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, link.id));
    expect(l.usedCount).toBe(1);

    // crédito de saldo NÃO acontece no confirmed (só no RECEIVED)
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('recusado: retorna ok:false, card_cobranca refused com motivo, link_payment removida e usedCount não incrementa', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);

    const res = await criarCardCheckout(testDb, fakeCardClient({ refuse: true }), fakeCustomersClient(), baseArgs(link.slug));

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
        baseArgs(link.slug),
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
});

describe('processCardWebhook — RECEIVED / chargeback / refund', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  it('RECEIVED credita o líquido via creditCashIn uma única vez (idempotente) e marca received', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();

    const r1 = await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_1',
      cardCobrancaId,
      event: 'RECEIVED',
    });
    expect(r1).toEqual({ processed: true, creditedUserId: user.id });

    expect(await getSaldo(testDb, user.id)).toBe(9750);
    expect((await getSaldoPorCarteira(testDb, user.id)).asaas).toBe(9750);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('received');
    expect(cob.receivedAt).not.toBeNull();

    // mesmo providerEventId → dedupe do evento, não reprocessa
    const dup = await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_1',
      cardCobrancaId,
      event: 'RECEIVED',
    });
    expect(dup.processed).toBe(false);

    // evento NOVO com o mesmo efeito → creditCashIn é idempotente, saldo não duplica
    await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_2',
      cardCobrancaId,
      event: 'RECEIVED',
    });
    expect(await getSaldo(testDb, user.id)).toBe(9750);

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardcob:${cardCobrancaId}`));
    expect(txs).toHaveLength(1);
    expect(txs[0].direcao).toBe('cash_in');
    expect(txs[0].provider).toBe('asaas');
  });

  it('CHARGEBACK após RECEIVED estorna o crédito (idempotente entre eventos), marca chargeback e notifica o vendedor', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_1', cardCobrancaId, event: 'RECEIVED' });
    expect(await getSaldo(testDb, user.id)).toBe(9750);

    const r = await processCardWebhook(testDb, {
      providerEventId: 'evt_cb_1',
      cardCobrancaId,
      event: 'CHARGEBACK',
    });
    expect(r.processed).toBe(true);

    expect(await getSaldo(testDb, user.id)).toBe(0);
    expect((await getSaldoPorCarteira(testDb, user.id)).asaas).toBe(0);

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cardCobrancaId));
    expect(cob.status).toBe('chargeback');

    const revs = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `cardrev:${cardCobrancaId}`));
    expect(revs).toHaveLength(1);
    expect(revs[0].direcao).toBe('cash_out');
    expect(revs[0].estado).toBe('completed');

    // notificação in-app pro vendedor
    const notifs = await testDb.select().from(notificacoes).where(eq(notificacoes.userId, user.id));
    expect(notifs.some((n) => n.tipo === 'card_chargeback')).toBe(true);

    // evento NOVO de estorno não debita de novo (cardrev: é idempotente)
    await processCardWebhook(testDb, { providerEventId: 'evt_cb_2', cardCobrancaId, event: 'REFUNDED' });
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('CHARGEBACK após saque do vendedor deixa o saldo NEGATIVO (dívida — não bloqueia)', async () => {
    const { user, cardCobrancaId } = await approvedCheckout();
    await processCardWebhook(testDb, { providerEventId: 'evt_recv_1', cardCobrancaId, event: 'RECEIVED' });

    // vendedor "sacou" tudo: zera os saldos antes do chargeback
    await testDb
      .update(contas)
      .set({ saldoDisponivelCents: 0, saldoAsaasCents: 0 })
      .where(eq(contas.userId, user.id));

    await processCardWebhook(testDb, { providerEventId: 'evt_cb_1', cardCobrancaId, event: 'CHARGEBACK' });

    expect(await getSaldo(testDb, user.id)).toBe(-9750);
    expect((await getSaldoPorCarteira(testDb, user.id)).asaas).toBe(-9750);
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
});
