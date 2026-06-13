import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes } from '@/src/db/schema';
import { GET } from './route';

async function inserirTx(userId: string, overrides: Partial<typeof transacoes.$inferInsert> = {}) {
  await testDb.insert(transacoes).values({
    userId, direcao: 'cash_in', estado: 'completed',
    valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
    contraparte: 'Fulano', idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  });
}

describe('GET /api/transacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://test/api/transacoes'));
    expect(res.status).toBe(401);
  });

  it('returns paginated transactions for the authenticated user', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    await inserirTx(user.id, { direcao: 'cash_in' });
    await inserirTx(user.id, { direcao: 'cash_out' });

    const res = await GET(new Request('http://test/api/transacoes?limit=1'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.total).toBe(2);
    expect(body.hasMore).toBe(true);
  });

  it('filters by direcao', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    await inserirTx(user.id, { direcao: 'cash_in' });
    await inserirTx(user.id, { direcao: 'cash_out' });

    const res = await GET(new Request('http://test/api/transacoes?direcao=cash_out'));
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0].direcao).toBe('cash_out');
  });

  it('returns 400 for an invalid direcao', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/transacoes?direcao=invalid'));
    expect(res.status).toBe(400);
  });

  it('returns 400 when ate is before de', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/transacoes?de=2026-02-01&ate=2026-01-01'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('INVALID_PERIOD');
  });
});
