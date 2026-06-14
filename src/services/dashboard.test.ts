import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes } from '@/src/db/schema';
import { obterResumoDashboard } from './dashboard';

async function inserirTx(userId: string, o: Partial<typeof transacoes.$inferInsert> = {}) {
  await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoBspayCents: 0,
    liquidoCents: 9750,
    contraparte: 'Fulano',
    idempotencyKey: `tx-${Math.random()}`,
    ...o,
  });
}

describe('obterResumoDashboard', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna saldo e limite da conta', async () => {
    const { user } = await createUser({ saldo: 50000, dailyLimit: 300000 });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.saldoDisponivelCents).toBe(50000);
    expect(r.dailyLimitCents).toBe(300000);
  });

  it('soma recebido e enviado de hoje (apenas completed, apenas do usuário)', async () => {
    const { user } = await createUser({ dailyLimit: 1000000 });
    const { user: outro } = await createUser();
    const agora = new Date();
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 0, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 5000, taxaCents: 0, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_out', valorBaseCents: 8000, taxaCents: 200, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', estado: 'pending_payment', valorBaseCents: 99999, createdAt: agora });
    await inserirTx(outro.id, { direcao: 'cash_in', valorBaseCents: 99999, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 99999, taxaCents: 0, createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000) });

    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.recebidoHojeCents).toBe(15000);
    expect(r.enviadoHojeCents).toBe(8200);
    expect(r.qtdRecebidoHoje).toBe(2);
    expect(r.qtdEnviadoHoje).toBe(1);
    expect(r.limiteDiarioRestanteCents).toBe(1000000 - 8200);
  });

  it('limite restante nunca é negativo', async () => {
    const { user } = await createUser({ dailyLimit: 1000 });
    await inserirTx(user.id, { direcao: 'cash_out', valorBaseCents: 5000, taxaCents: 0, createdAt: new Date() });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.limiteDiarioRestanteCents).toBe(0);
  });
});
