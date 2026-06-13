import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes } from '@/src/db/schema';
import { listarTransacoes, obterTransacao } from './extrato';
import { DomainError } from '@/src/lib/errors';

async function inserirTx(userId: string, overrides: Partial<typeof transacoes.$inferInsert> = {}) {
  const [tx] = await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoBspayCents: 0,
    liquidoCents: 9750,
    contraparte: 'Fulano',
    idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  }).returning();
  return tx;
}

describe('listarTransacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lists only the user own transactions, newest first, with total/hasMore', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();

    const t1 = await inserirTx(user.id, { createdAt: new Date('2026-01-01T10:00:00Z') });
    const t2 = await inserirTx(user.id, { createdAt: new Date('2026-01-02T10:00:00Z') });
    await inserirTx(other.id, { createdAt: new Date('2026-01-03T10:00:00Z') });

    const result = await listarTransacoes(testDb, user.id, { limit: 1 });

    expect(result.total).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe(t2.id);
    expect(result.hasMore).toBe(true);

    const page2 = await listarTransacoes(testDb, user.id, { limit: 1, offset: 1 });
    expect(page2.items[0].id).toBe(t1.id);
    expect(page2.hasMore).toBe(false);
  });

  it('filters by direcao and estado', async () => {
    const { user } = await createUser();
    await inserirTx(user.id, { direcao: 'cash_in', estado: 'completed' });
    await inserirTx(user.id, { direcao: 'cash_out', estado: 'failed' });

    const cashOut = await listarTransacoes(testDb, user.id, { direcao: 'cash_out' });
    expect(cashOut.items).toHaveLength(1);
    expect(cashOut.items[0].direcao).toBe('cash_out');

    const failed = await listarTransacoes(testDb, user.id, { estado: 'failed' });
    expect(failed.items).toHaveLength(1);
    expect(failed.items[0].estado).toBe('failed');
  });

  it('filters by period (de/ate) and busca (contraparte)', async () => {
    const { user } = await createUser();
    await inserirTx(user.id, { contraparte: 'Maria Silva', createdAt: new Date('2026-01-05T10:00:00Z') });
    await inserirTx(user.id, { contraparte: 'João Souza', createdAt: new Date('2026-02-10T10:00:00Z') });

    const jan = await listarTransacoes(testDb, user.id, { de: '2026-01-01', ate: '2026-01-31' });
    expect(jan.items).toHaveLength(1);
    expect(jan.items[0].contraparte).toBe('Maria Silva');

    const busca = await listarTransacoes(testDb, user.id, { busca: 'joão' });
    expect(busca.items).toHaveLength(1);
    expect(busca.items[0].contraparte).toBe('João Souza');
  });

  it('throws INVALID_PERIOD when ate is before de', async () => {
    const { user } = await createUser();
    await expect(listarTransacoes(testDb, user.id, { de: '2026-02-01', ate: '2026-01-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });

  it('throws INVALID_PAGINATION for out-of-range limit/offset', async () => {
    const { user } = await createUser();
    await expect(listarTransacoes(testDb, user.id, { limit: 0 }))
      .rejects.toMatchObject({ code: 'INVALID_PAGINATION' });
    await expect(listarTransacoes(testDb, user.id, { limit: 101 }))
      .rejects.toMatchObject({ code: 'INVALID_PAGINATION' });
    await expect(listarTransacoes(testDb, user.id, { offset: -1 }))
      .rejects.toMatchObject({ code: 'INVALID_PAGINATION' });
  });
});

describe('obterTransacao', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns the transaction when owned by user', async () => {
    const { user } = await createUser();
    const tx = await inserirTx(user.id);

    const found = await obterTransacao(testDb, user.id, tx.id);
    expect(found?.id).toBe(tx.id);
  });

  it('returns null when transaction belongs to another user', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const tx = await inserirTx(other.id);

    expect(await obterTransacao(testDb, user.id, tx.id)).toBeNull();
  });

  it('returns null for a malformed id without hitting the database', async () => {
    const { user } = await createUser();
    expect(await obterTransacao(testDb, user.id, 'not-a-uuid')).toBeNull();
  });
});
