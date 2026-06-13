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
import { hashPassword, verifyPassword } from '@/src/services/auth';
import { POST } from './route';

describe('POST /api/seguranca/senha', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function req(body: unknown) {
    return new Request('http://localhost/api/seguranca/senha', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  it('returns 401 when not authenticated', async () => {
    const res = await POST(req({ senhaAtual: 'x', novaSenha: 'NovaSenha123' }));
    expect(res.status).toBe(401);
  });

  it('changes the password when the current password is correct', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'SenhaAtual1!', novaSenha: 'SenhaNova2!' }));
    expect(res.status).toBe(200);

    const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaNova2!')).toBe(true);
  });

  it('returns 401 when the current password is wrong', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'errada', novaSenha: 'SenhaNova2!' }));
    expect(res.status).toBe(401);
  });

  it('returns 400 when the new password is too short', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'SenhaAtual1!', novaSenha: 'short' }));
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.code).toBe('WEAK_PASSWORD');
  });

  it('returns 400 when the new password equals the current one', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'SenhaAtual1!', novaSenha: 'SenhaAtual1!' }));
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.code).toBe('SAME_PASSWORD');
  });
});
