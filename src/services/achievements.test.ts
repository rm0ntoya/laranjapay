import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { buildStats } from '@/services/achievements';
import { transacoes } from '@/db/schema';

async function addRecebimento(userId: string, valorCents: number, estado: 'completed' | 'pending_payment' = 'completed') {
  await testDb.insert(transacoes).values({
    userId, direcao: 'cash_in', estado,
    valorBaseCents: valorCents, taxaCents: 0, custoGatewayCents: 0, liquidoCents: valorCents,
    idempotencyKey: `k-${userId}-${Math.random()}`,
  });
}

describe('buildStats', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('soma só recebimentos concluídos', async () => {
    const { user } = await createUser();
    await addRecebimento(user.id, 30000);
    await addRecebimento(user.id, 20000);
    await addRecebimento(user.id, 99999, 'pending_payment'); // ignorado
    const s = await buildStats(testDb, user.id);
    expect(s.totalRecebidoCents).toBe(50000);
    expect(s.numRecebimentos).toBe(2);
    expect(s.temPrimeiraCobranca).toBe(true);
  });

  it('zero quando sem transações', async () => {
    const { user } = await createUser();
    const s = await buildStats(testDb, user.id);
    expect(s.totalRecebidoCents).toBe(0);
    expect(s.numRecebimentos).toBe(0);
    expect(s.temPrimeiraCobranca).toBe(false);
    expect(s.temPrimeiroSaque).toBe(false);
  });

  it('contaVerificada reflete email+kyc', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    const s = await buildStats(testDb, user.id);
    // createUser não marca emailVerified → false mesmo com kyc approved
    expect(s.contaVerificada).toBe(false);
  });
});
