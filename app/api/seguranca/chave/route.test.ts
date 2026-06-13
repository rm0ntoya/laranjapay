import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { hashPassword } from '@/src/services/auth';
import { verifySecurityKey } from '@/src/services/security-key';
import { POST } from './route';

describe('POST /api/seguranca/chave', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function req(body: unknown) {
    return new Request('http://localhost/api/seguranca/chave', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  it('returns 401 when not authenticated', async () => {
    const res = await POST(req({ password: 'x', key: '246810' }));
    expect(res.status).toBe(401);
  });

  it('sets the security key when the password matches', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('correcthorsebattery') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ password: 'correcthorsebattery', key: '246810' }));
    expect(res.status).toBe(200);
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('returns 401 when the password is wrong', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('correcthorsebattery') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ password: 'wrong', key: '246810' }));
    expect(res.status).toBe(401);
  });

  it('returns 400 for an invalid key (not 6 digits / trivial)', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('correcthorsebattery') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ password: 'correcthorsebattery', key: '123456' }));
    expect(res.status).toBe(400);
  });
});
