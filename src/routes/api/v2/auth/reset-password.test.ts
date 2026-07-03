import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users, mobileRefreshTokens } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { requestPasswordReset } from '@/services/verification';
import { registerMobile } from '@/services/mobile-auth-flows';
import { mobileLogin } from '@/services/mobile-auth';
import { hashPassword, verifyPassword } from '@/services/auth';
import { Route } from './reset-password';

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown) {
  return new Request('http://localhost/api/v2/auth/reset-password', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/v2/auth/reset-password', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  it('200, troca a senha e revoga refresh tokens mobile existentes', async () => {
    const { userId } = await registerMobile(testDb, { email: 'reset@test.com', password: 'Senha-Antiga!123', cpf: '52998224725' });
    await testDb.update(users).set({ passwordHash: await hashPassword('Senha-Antiga!123') }).where(eq(users.id, userId));
    const login = await mobileLogin(testDb, { email: 'reset@test.com', password: 'Senha-Antiga!123' });
    void login;

    const { code } = await requestPasswordReset(testDb, 'reset@test.com');
    const res = await POST({ request: req({ email: 'reset@test.com', code, newPassword: 'Senha-Nova!456' }) });
    expect(res.status).toBe(200);

    const [u] = await testDb.select().from(users).where(eq(users.id, userId));
    expect(await verifyPassword(u.passwordHash, 'Senha-Nova!456')).toBe(true);

    const [token] = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.userId, userId));
    expect(token.revokedAt).not.toBeNull();
  });

  it('401 INVALID_CODE com código errado', async () => {
    await registerMobile(testDb, { email: 'wrong@test.com', password: 'Senha-Forte!123', cpf: '52998224725' });
    await requestPasswordReset(testDb, 'wrong@test.com');
    const res = await POST({ request: req({ email: 'wrong@test.com', code: '000000', newPassword: 'Nova-Senha!789' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('INVALID_CODE');
  });

  it('422 WEAK_PASSWORD pra nova senha curta', async () => {
    await registerMobile(testDb, { email: 'fraca@test.com', password: 'Senha-Forte!123', cpf: '52998224725' });
    const { code } = await requestPasswordReset(testDb, 'fraca@test.com');
    const res = await POST({ request: req({ email: 'fraca@test.com', code, newPassword: '123' }) });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('WEAK_PASSWORD');
  });

  it('400 quando falta campo obrigatório', async () => {
    const res = await POST({ request: req({ email: 'a@test.com' }) });
    expect(res.status).toBe(400);
  });
});
