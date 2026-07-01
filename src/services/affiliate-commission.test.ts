import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { affiliateCommissions, affiliateConversions, users, transacoes } from '@/db/schema';
import { criarAfiliado } from './affiliate';
import { creditCashIn, completeCashOut, debitCashOut } from './ledger';
import { gerarComissaoSeIndicado as gerarComissaoDireto } from './affiliate-commission';

async function atribuirIndicado(referredUserId: string, affiliateId: string) {
  await testDb.update(users).set({ referredByAffiliateId: affiliateId }).where(eq(users.id, referredUserId));
}

describe('gerarComissaoSeIndicado', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria comissão pendente quando indicado faz cash-in com margem positiva', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id }); // commissionRateBps default 2000 (20%)

    const { user: indicado } = await createUser({ saldo: 0 });
    await atribuirIndicado(indicado.id, affiliate.id);

    await creditCashIn(testDb, {
      userId: indicado.id, idempotencyKey: 'cashin-1',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.userId, indicado.id));

    const rows = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, tx.id));
    expect(rows.length).toBe(1);
    const c = rows[0];
    expect(c.affiliateId).toBe(affiliate.id);
    expect(c.referredUserId).toBe(indicado.id);
    expect(c.transactionAmountCents).toBe(10000);
    expect(c.clientFeeCents).toBe(500);
    expect(c.supplierCostCents).toBe(300);
    expect(c.platformMarginCents).toBe(200); // 500 - 300
    expect(c.commissionRateBps).toBe(2000);
    expect(c.commissionCents).toBe(40); // floor(200 * 2000 / 10000)
    expect(c.status).toBe('pendente');
  });

  it('não cria comissão para usuário não-indicado', async () => {
    const { user } = await createUser({ saldo: 0 });

    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'cashin-2',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });

    const rows = await testDb.select().from(affiliateCommissions);
    expect(rows.length).toBe(0);
  });

  it('não cria comissão quando margem <= 0', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: indicado } = await createUser({ saldo: 0 });
    await atribuirIndicado(indicado.id, affiliate.id);

    await creditCashIn(testDb, {
      userId: indicado.id, idempotencyKey: 'cashin-3',
      valorBaseCents: 10000, taxaCents: 300, custoGatewayCents: 300, provider: 'onlyup', // margem 0
    });

    const rows = await testDb.select().from(affiliateCommissions);
    expect(rows.length).toBe(0);
  });

  it('é idempotente: chamar duas vezes para a mesma transação não duplica', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: indicado } = await createUser({ saldo: 0 });
    await atribuirIndicado(indicado.id, affiliate.id);

    await creditCashIn(testDb, {
      userId: indicado.id, idempotencyKey: 'cashin-4',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.userId, indicado.id));

    // chama diretamente de novo para a mesma transação
    await gerarComissaoDireto(testDb, { transacaoId: tx.id });
    await gerarComissaoDireto(testDb, { transacaoId: tx.id });

    const rows = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, tx.id));
    expect(rows.length).toBe(1);
  });

  it('marca status em_analise quando a conversão do indicado tem needsReview=true', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: indicado } = await createUser({ saldo: 0 });
    await atribuirIndicado(indicado.id, affiliate.id);
    await testDb.insert(affiliateConversions).values({
      affiliateId: affiliate.id, referredUserId: indicado.id, needsReview: true,
    });

    await creditCashIn(testDb, {
      userId: indicado.id, idempotencyKey: 'cashin-5',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });

    const rows = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.referredUserId, indicado.id));
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe('em_analise');
  });

  it('gera comissão no cash-out somente após completeCashOut (estado completed)', async () => {
    const { user: affUser } = await createUser({});
    const affiliate = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: indicado } = await createUser({ saldo: 100000 });
    await atribuirIndicado(indicado.id, affiliate.id);

    const { transacaoId } = await debitCashOut(testDb, {
      userId: indicado.id, idempotencyKey: 'cashout-1',
      amountCents: 10000, taxaCents: 500, custoGatewayCents: 300, provider: 'onlyup',
    });

    // ainda 'processing': nenhuma comissão deve existir
    let rows = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, transacaoId));
    expect(rows.length).toBe(0);

    await completeCashOut(testDb, transacaoId, 'bspay-ref-1');

    rows = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, transacaoId));
    expect(rows.length).toBe(1);
    expect(rows[0].commissionCents).toBe(40);
  });
});
