import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { affiliateCommissions, affiliates, users, transacoes, auditLog } from '@/db/schema';
import { criarAfiliado } from './affiliate';
import { creditCashIn } from './ledger';
import { marcarTransacaoEstornada, disponivelLiquidaCents } from './affiliate-clawback';

async function atribuirIndicado(referredUserId: string, affiliateId: string) {
  await testDb.update(users).set({ referredByAffiliateId: affiliateId }).where(eq(users.id, referredUserId));
}

async function criarComissao(opts: { idempotencyKey: string }) {
  const { user: affUser } = await createUser({});
  const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
  const { user: indicado } = await createUser({ saldo: 0 });
  await atribuirIndicado(indicado.id, affiliate.id);

  await creditCashIn(testDb, {
    userId: indicado.id, idempotencyKey: opts.idempotencyKey,
    valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
  });

  const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.userId, indicado.id));
  const [commission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, tx.id));
  return { tx, commission, affiliate, indicado, affUser };
}

describe('marcarTransacaoEstornada', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('estorno antes de pagar (pendente): comissão cancelada com reason, debt inalterado', async () => {
    const { tx, commission, affiliate, affUser } = await criarComissao({ idempotencyKey: 'cb-1' });
    expect(commission.status).toBe('pendente');

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'fraude detectada',
    });

    const [updatedCommission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updatedCommission.status).toBe('cancelada');
    expect(updatedCommission.cancelReason).toBe('fraude detectada');

    const [updatedAffiliate] = await testDb.select().from(affiliates).where(eq(affiliates.id, affiliate.id));
    expect(updatedAffiliate.debtCents).toBe(0);

    const [updatedTx] = await testDb.select().from(transacoes).where(eq(transacoes.id, tx.id));
    expect(updatedTx.estornada).toBe(true);
    expect(updatedTx.estornadaEm).not.toBeNull();
  });

  it('estorno antes de pagar (disponivel): comissão cancelada, debt inalterado', async () => {
    const { tx, commission, affiliate, affUser } = await criarComissao({ idempotencyKey: 'cb-2' });
    await testDb.update(affiliateCommissions).set({ status: 'disponivel' }).where(eq(affiliateCommissions.id, commission.id));

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'chargeback',
    });

    const [updatedCommission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updatedCommission.status).toBe('cancelada');
    expect(updatedCommission.cancelReason).toBe('chargeback');

    const [updatedAffiliate] = await testDb.select().from(affiliates).where(eq(affiliates.id, affiliate.id));
    expect(updatedAffiliate.debtCents).toBe(0);
  });

  it('estorno depois de paga: comissão cancelada + debt aumenta por commissionCents', async () => {
    const { tx, commission, affiliate, affUser } = await criarComissao({ idempotencyKey: 'cb-3' });
    await testDb.update(affiliateCommissions).set({ status: 'paga', paidAt: new Date() }).where(eq(affiliateCommissions.id, commission.id));

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'estorno pós-pagamento',
    });

    const [updatedCommission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updatedCommission.status).toBe('cancelada');
    expect(updatedCommission.cancelReason).toBe('estorno pós-pagamento');

    const [updatedAffiliate] = await testDb.select().from(affiliates).where(eq(affiliates.id, affiliate.id));
    expect(updatedAffiliate.debtCents).toBe(commission.commissionCents);
  });

  it('registro de comissão nunca é deletado — permanece com status cancelada', async () => {
    const { tx, commission, affUser } = await criarComissao({ idempotencyKey: 'cb-4' });

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'teste',
    });

    const rows = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe('cancelada');
  });

  it('grava audit log quando há comissão associada', async () => {
    const { tx, commission, affUser } = await criarComissao({ idempotencyKey: 'cb-5' });

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'auditoria teste',
    });

    const logs = await testDb.select().from(auditLog).where(eq(auditLog.entityId, commission.id));
    expect(logs.length).toBe(1);
    expect(logs[0].action).toBe('affiliate.commission.estorno');
    expect(logs[0].reason).toBe('auditoria teste');
  });

  it('chamar duas vezes na mesma transação não duplica débito (idempotente)', async () => {
    const { tx, commission, affiliate, affUser } = await criarComissao({ idempotencyKey: 'cb-6' });
    await testDb.update(affiliateCommissions).set({ status: 'paga', paidAt: new Date() }).where(eq(affiliateCommissions.id, commission.id));

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'estorno 1',
    });
    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'estorno 2 (no-op esperado)',
    });

    const [updatedAffiliate] = await testDb.select().from(affiliates).where(eq(affiliates.id, affiliate.id));
    expect(updatedAffiliate.debtCents).toBe(commission.commissionCents); // não dobrou

    const [updatedCommission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updatedCommission.cancelReason).toBe('estorno 1'); // segunda chamada foi no-op
  });

  it('transação sem comissão associada: apenas marca estornada, sem erro', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'cb-7',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });
    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));

    await expect(marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: user.id, reason: 'sem afiliado',
    })).resolves.toBeUndefined();

    const [updatedTx] = await testDb.select().from(transacoes).where(eq(transacoes.id, tx.id));
    expect(updatedTx.estornada).toBe(true);
  });

  it('comissão já cancelada permanece cancelada (não reabre), mas transação é marcada', async () => {
    const { tx, commission, affUser } = await criarComissao({ idempotencyKey: 'cb-8' });
    await testDb.update(affiliateCommissions).set({ status: 'cancelada', cancelReason: 'motivo original' }).where(eq(affiliateCommissions.id, commission.id));

    await marcarTransacaoEstornada(testDb, {
      transacaoId: tx.id, adminUserId: affUser.id, reason: 'novo motivo (não deve sobrescrever)',
    });

    const [updatedCommission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updatedCommission.cancelReason).toBe('motivo original');

    const [updatedTx] = await testDb.select().from(transacoes).where(eq(transacoes.id, tx.id));
    expect(updatedTx.estornada).toBe(true);
  });
});

describe('disponivelLiquidaCents', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna soma de comissões disponivel menos debt_cents', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: indicado1 } = await createUser({ saldo: 0 });
    const { user: indicado2 } = await createUser({ saldo: 0 });
    await atribuirIndicado(indicado1.id, affiliate.id);
    await atribuirIndicado(indicado2.id, affiliate.id);

    await creditCashIn(testDb, {
      userId: indicado1.id, idempotencyKey: 'dl-1',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });
    await creditCashIn(testDb, {
      userId: indicado2.id, idempotencyKey: 'dl-2',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });

    const commissions = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.affiliateId, affiliate.id));
    expect(commissions.length).toBe(2);

    await testDb.update(affiliateCommissions).set({ status: 'disponivel' }).where(eq(affiliateCommissions.id, commissions[0].id));
    await testDb.update(affiliateCommissions).set({ status: 'disponivel' }).where(eq(affiliateCommissions.id, commissions[1].id));

    await testDb.update(affiliates).set({ debtCents: 10 }).where(eq(affiliates.id, affiliate.id));

    const totalDisponivel = commissions[0].commissionCents + commissions[1].commissionCents;
    const result = await disponivelLiquidaCents(testDb, affiliate.id);
    expect(result).toBe(totalDisponivel - 10);
  });

  it('nunca retorna negativo quando debt excede o disponível', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: indicado } = await createUser({ saldo: 0 });
    await atribuirIndicado(indicado.id, affiliate.id);

    await creditCashIn(testDb, {
      userId: indicado.id, idempotencyKey: 'dl-3',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });
    const [commission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.affiliateId, affiliate.id));
    await testDb.update(affiliateCommissions).set({ status: 'disponivel' }).where(eq(affiliateCommissions.id, commission.id));

    await testDb.update(affiliates).set({ debtCents: commission.commissionCents + 1000 }).where(eq(affiliates.id, affiliate.id));

    const result = await disponivelLiquidaCents(testDb, affiliate.id);
    expect(result).toBe(0);
  });

  it('retorna 0 quando não há comissões disponíveis e não há débito', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });

    const result = await disponivelLiquidaCents(testDb, affiliate.id);
    expect(result).toBe(0);
  });
});
