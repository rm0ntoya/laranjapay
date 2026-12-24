import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cardCobrancas, contas, notificacoes, transacoes } from '@/db/schema';
import { creditCashIn, getSaldo } from '@/services/ledger';
import { liberarSaldoCartaoVencido, getSaldoPendenteCartao } from '@/services/card-balance-release';
import { processCardWebhook } from '@/services/card-checkout';
import { avisarEstornoManual, estornarTransacao, estornarVendaCartao } from './estorno-manual';

async function criarVendaCartao(userId: string, opts: {
  liquido?: number;
  status?: 'confirmed' | 'received';
  availableAt?: Date | null;
} = {}) {
  const [cob] = await testDb.insert(cardCobrancas).values({
    userId,
    valorCents: 7000,
    taxaCents: 0,
    liquidoCents: opts.liquido ?? 7000,
    custoGatewayCents: 0,
    installmentCount: 1,
    status: opts.status ?? 'received',
    payerName: 'Comprador Teste',
    payerCpfCnpj: '11144477735',
    payerEmail: 'c@t.com',
    asaasPaymentId: `pay_${Math.random().toString(36).slice(2)}`,
    receivedAt: new Date(),
    availableAt: opts.availableAt === undefined ? new Date(Date.now() - 1000) : opts.availableAt,
  }).returning();
  return cob;
}

describe('estornarVendaCartao', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('venda já liberada e sacada deixa o saldo NEGATIVO', async () => {
    // Cenário do produto: usuário tem R$10, venda de R$70 é estornada → saldo -R$60.
    const { user } = await createUser({ saldo: 1000 });
    const cob = await criarVendaCartao(user.id, { liquido: 7000 });
    await liberarSaldoCartaoVencido(testDb); // cron credita os 70 → saldo 80
    expect(await getSaldo(testDb, user.id)).toBe(8000);

    const r = await estornarVendaCartao(testDb, { cardCobrancaId: cob.id });

    expect(r.debitadoCents).toBe(7000);
    expect(r.canceladoPendenteCents).toBe(0);
    expect(r.saldoDepoisCents).toBe(1000);

    // e agora o caso do saque: o usuário tira os R$10 que sobraram e o estorno vem depois
    const { user: u2 } = await createUser({ saldo: 1000 });
    const cob2 = await criarVendaCartao(u2.id, { liquido: 7000 });
    await liberarSaldoCartaoVencido(testDb);
    // simula saque de tudo (80) — saldo zerado
    await testDb.insert(transacoes).values({
      userId: u2.id, direcao: 'cash_out', estado: 'completed',
      valorBaseCents: 8000, taxaCents: 0, custoGatewayCents: 0, liquidoCents: -8000,
      provider: 'asaas', idempotencyKey: `saque-teste:${u2.id}`,
    });
    // zera TODAS as colunas de carteira junto com o total — `saldo_wallets_sum_total` exige
    // que a soma das carteiras bata com saldo_disponivel_cents.
    await testDb
      .update(contas)
      .set({
        saldoDisponivelCents: 0, saldoOnlyupCents: 0, saldoGgpixCents: 0,
        saldoAsaasCents: 0, saldoEfiCents: 0,
      })
      .where(eq(contas.userId, u2.id));

    const r2 = await estornarVendaCartao(testDb, { cardCobrancaId: cob2.id });
    expect(r2.debitadoCents).toBe(7000);
    expect(r2.saldoDepoisCents).toBe(-7000); // dívida registrada
  });

  it('venda ainda NÃO liberada sai do saldo pendente sem debitar nada', async () => {
    const { user } = await createUser({ saldo: 1000 });
    const cob = await criarVendaCartao(user.id, { liquido: 7000, availableAt: new Date(Date.now() + 86_400_000) });
    expect(await getSaldoPendenteCartao(testDb, user.id)).toBe(7000);

    const r = await estornarVendaCartao(testDb, { cardCobrancaId: cob.id });

    expect(r.debitadoCents).toBe(0);
    expect(r.canceladoPendenteCents).toBe(7000);
    expect(r.saldoDepoisCents).toBe(1000); // saldo intocado
    expect(await getSaldoPendenteCartao(testDb, user.id)).toBe(0);
  });

  it('o cron NUNCA libera uma venda estornada, mesmo com o hold vencido', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarVendaCartao(user.id, { liquido: 7000, availableAt: new Date(Date.now() - 1000) });

    await estornarVendaCartao(testDb, { cardCobrancaId: cob.id });

    const { liberadas } = await liberarSaldoCartaoVencido(testDb);
    expect(liberadas).toBe(0);
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('PAYMENT_RECEIVED da Asaas depois do estorno não ressuscita o crédito', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarVendaCartao(user.id, { liquido: 7000, status: 'confirmed', availableAt: null });

    await estornarVendaCartao(testDb, { cardCobrancaId: cob.id });

    // a Asaas confirma a liquidação DEPOIS do estorno
    await processCardWebhook(testDb, {
      providerEventId: 'evt_recv_pos_estorno',
      cardCobrancaId: cob.id,
      event: 'RECEIVED',
    });

    const [depois] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cob.id));
    expect(depois.status).toBe('chargeback'); // não voltou para 'received'

    const { liberadas } = await liberarSaldoCartaoVencido(testDb);
    expect(liberadas).toBe(0);
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('estornar duas vezes é bloqueado (não debita em dobro)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarVendaCartao(user.id, { liquido: 7000 });
    await liberarSaldoCartaoVencido(testDb);

    await estornarVendaCartao(testDb, { cardCobrancaId: cob.id });
    await expect(estornarVendaCartao(testDb, { cardCobrancaId: cob.id })).rejects.toThrow(/já foi estornada/);

    expect(await getSaldo(testDb, user.id)).toBe(0); // 7000 creditado, 7000 debitado
  });

  it('venda inexistente → NotFound', async () => {
    await expect(
      estornarVendaCartao(testDb, { cardCobrancaId: '00000000-0000-0000-0000-000000000000' }),
    ).rejects.toThrow();
  });
});

describe('estornarTransacao', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  async function creditar(userId: string, valorCents: number) {
    await creditCashIn(testDb, {
      userId,
      idempotencyKey: `pix-teste:${userId}:${valorCents}`,
      valorBaseCents: valorCents,
      taxaCents: 0,
      custoGatewayCents: 0,
      provider: 'asaas',
      contraparte: 'Comprador Teste',
      providerRef: 'ref-teste',
    });
    const [t] = await testDb.select().from(transacoes).where(eq(transacoes.userId, userId));
    return t;
  }

  it('debita o líquido e permite saldo negativo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const t = await creditar(user.id, 7000);
    expect(await getSaldo(testDb, user.id)).toBe(7000);

    const r = await estornarTransacao(testDb, { transacaoId: t.id });

    expect(r.debitadoCents).toBe(7000);
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('estorno repetido não debita de novo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const t = await creditar(user.id, 7000);

    await estornarTransacao(testDb, { transacaoId: t.id });
    await expect(estornarTransacao(testDb, { transacaoId: t.id })).rejects.toThrow(/já foi estornada/);

    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('deixa a carteira NÃO-asaas negativa (migration 0097 removeu as travas restantes)', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: `pix-onlyup:${user.id}`,
      valorBaseCents: 7000, taxaCents: 0, custoGatewayCents: 0,
      provider: 'onlyup', contraparte: 'Comprador', providerRef: 'ref-onlyup',
    });
    const [t] = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    // usuário saca tudo antes do estorno chegar
    await testDb.update(contas).set({
      saldoDisponivelCents: 0, saldoOnlyupCents: 0, saldoGgpixCents: 0,
      saldoAsaasCents: 0, saldoEfiCents: 0,
    }).where(eq(contas.userId, user.id));

    await estornarTransacao(testDb, { transacaoId: t.id });

    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoOnlyupCents).toBe(-7000);
    expect(c.saldoDisponivelCents).toBe(-7000);
  });

  it('recusa estornar uma saída (cash_out)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const [saida] = await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_out', estado: 'completed',
      valorBaseCents: 1000, taxaCents: 0, custoGatewayCents: 0, liquidoCents: -1000,
      provider: 'asaas', idempotencyKey: `out:${user.id}`,
    }).returning();

    await expect(estornarTransacao(testDb, { transacaoId: saida.id })).rejects.toThrow(/só entradas/);
  });
});

describe('avisarEstornoManual', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('avisa que o comprador solicitou o estorno e alerta sobre saldo negativo', async () => {
    const { user } = await createUser({ saldo: 0 });

    await avisarEstornoManual(testDb, user.id, {
      debitadoCents: 7000, canceladoPendenteCents: 0, saldoDepoisCents: -6000,
    });

    const [n] = await testDb.select().from(notificacoes).where(eq(notificacoes.userId, user.id));
    expect(n.tipo).toBe('estorno_comprador');
    expect(n.mensagem).toContain('estorno');
    expect(n.mensagem).toContain('70,00');
    expect(n.mensagem).toContain('negativo');
    expect(n.mensagem).toContain('60,00');
  });

  it('quando o valor era pendente, diz que não será liberado (sem falar em débito)', async () => {
    const { user } = await createUser({ saldo: 0 });

    await avisarEstornoManual(testDb, user.id, {
      debitadoCents: 0, canceladoPendenteCents: 7000, saldoDepoisCents: 0,
    });

    const [n] = await testDb.select().from(notificacoes).where(eq(notificacoes.userId, user.id));
    expect(n.mensagem).toContain('não será liberado');
    expect(n.mensagem).not.toContain('negativo');
  });
});
