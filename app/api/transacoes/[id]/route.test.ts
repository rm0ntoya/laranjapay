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

describe('GET /api/transacoes/:id', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://test/api/transacoes/x'), { params: Promise.resolve({ id: 'x' }) });
    expect(res.status).toBe(401);
  });

  it('returns the transaction when owned by the user', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    const [tx] = await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
      contraparte: 'Fulano', idempotencyKey: 'tx-detail-1',
    }).returning();

    const res = await GET(new Request(`http://test/api/transacoes/${tx.id}`), { params: Promise.resolve({ id: tx.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(tx.id);
    expect(body.liquidoCents).toBe(9750);
  });

  it('returns 404 when the transaction does not exist', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/transacoes/00000000-0000-0000-0000-000000000000'), {
      params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000000' }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 404 when the transaction belongs to another user', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    sessionStore.userId = user.id;
    const [tx] = await testDb.insert(transacoes).values({
      userId: other.id, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
      contraparte: 'Fulano', idempotencyKey: 'tx-detail-2',
    }).returning();

    const res = await GET(new Request(`http://test/api/transacoes/${tx.id}`), { params: Promise.resolve({ id: tx.id }) });
    expect(res.status).toBe(404);
  });
});
