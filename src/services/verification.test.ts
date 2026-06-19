import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { requestEmailCode, confirmEmailCode } from '@/services/verification';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('email verification', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera código de 6 dígitos e confirma, marcando emailVerified', async () => {
    const { user } = await createUser();
    const { code } = await requestEmailCode(testDb, user.id);
    expect(code).toMatch(/^\d{6}$/);
    const r = await confirmEmailCode(testDb, user.id, code);
    expect(r.ok).toBe(true);
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.emailVerified).toBe(true);
    expect(u.emailVerifiedAt).not.toBeNull();
  });

  it('rejeita código errado', async () => {
    const { user } = await createUser();
    await requestEmailCode(testDb, user.id);
    const r = await confirmEmailCode(testDb, user.id, '000000');
    expect(r.ok).toBe(false);
  });

  it('invalida após exceder tentativas', async () => {
    const { user } = await createUser();
    const { code } = await requestEmailCode(testDb, user.id);
    for (let i = 0; i < 5; i++) await confirmEmailCode(testDb, user.id, '111111');
    const r = await confirmEmailCode(testDb, user.id, code);
    expect(r.ok).toBe(false);
  });

  it('novo pedido invalida o código anterior', async () => {
    const { user } = await createUser();
    const first = await requestEmailCode(testDb, user.id);
    await requestEmailCode(testDb, user.id);
    const r = await confirmEmailCode(testDb, user.id, first.code);
    expect(r.ok).toBe(false);
  });
});
