import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { affiliateCommissions, users, transacoes } from '@/db/schema';
import { criarAfiliado } from './affiliate';
import { creditCashIn } from './ledger';
import { liberarComissoesVencidas } from './affiliate-release';

async function atribuirIndicado(referredUserId: string, affiliateId: string) {
  await testDb.update(users).set({ referredByAffiliateId: affiliateId }).where(eq(users.id, referredUserId));
}

function diasAtras(dias: number): Date {
  return new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
}

async function criarComissaoPendente(opts: { idempotencyKey: string }) {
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
  return { tx, commission, affiliate, indicado };
}

describe('liberarComissoesVencidas', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('libera comissão pendente cuja transação tem 31+ dias e não foi estornada', async () => {
    const { tx, commission } = await criarComissaoPendente({ idempotencyKey: 'release-1' });
    expect(commission.status).toBe('pendente');

    await testDb.update(transacoes).set({ createdAt: diasAtras(31) }).where(eq(transacoes.id, tx.id));

    const result = await liberarComissoesVencidas(testDb, { releaseDays: 30 });
    expect(result.liberadas).toBe(1);

    const [updated] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updated.status).toBe('disponivel');
    expect(updated.availableAt).not.toBeNull();
  });

  it('mantém pendente quando a transação tem apenas 10 dias', async () => {
    const { tx, commission } = await criarComissaoPendente({ idempotencyKey: 'release-2' });

    await testDb.update(transacoes).set({ createdAt: diasAtras(10) }).where(eq(transacoes.id, tx.id));

    const result = await liberarComissoesVencidas(testDb, { releaseDays: 30 });
    expect(result.liberadas).toBe(0);

    const [updated] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    expect(updated.status).toBe('pendente');
  });

  it('não libera quando a transação foi estornada (permanece pendente, não conta como liberada)', async () => {
    const { tx, commission } = await criarComissaoPendente({ idempotencyKey: 'release-3' });

    await testDb.update(transacoes)
      .set({ createdAt: diasAtras(31), estornada: true, estornadaEm: new Date() })
      .where(eq(transacoes.id, tx.id));

    const result = await liberarComissoesVencidas(testDb, { releaseDays: 30 });
    expect(result.liberadas).toBe(0);

    const [updated] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, commission.id));
    // Implementação: transação estornada é simplesmente ignorada (skip) — comissão
    // permanece no status em que estava (pendente), não é movida para disponivel nem para em_analise.
    expect(updated.status).toBe('pendente');
  });
});
