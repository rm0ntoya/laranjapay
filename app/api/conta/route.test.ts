import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { GET } from './route';

describe('GET /api/conta', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns saldo, limite diário e valor máximo de envio (aMax)', async () => {
    const { user } = await createUser({ saldo: 100000, dailyLimit: 500000 });
    sessionStore.userId = user.id;

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.saldoDisponivelCents).toBe(100000);
    expect(body.dailyLimitCents).toBe(500000);
    // aMax: maior A tal que A + fee(A) <= 100000, fee = 2% + 50
    expect(body.aMaxCents).toBe(97990);
  });
});
