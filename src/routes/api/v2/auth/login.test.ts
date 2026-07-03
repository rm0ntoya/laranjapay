import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import * as OTPAuth from 'otpauth';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, twoFactor } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { encryptSigningKey } from '@/lib/api-signature';
import { eq } from 'drizzle-orm';
import { Route } from './login';

const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function loginRequest(body: unknown) {
  return new Request('http://localhost/api/v2/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/v2/auth/login', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('200 com access_token, refresh_token e user, no formato do contrato', async () => {
    const { user } = await createUser({});
    const password = 'Senha-Forte!123';
    const passwordHash = await hashPassword(password);
    await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id));

    const res = await POST({ request: loginRequest({ email: user.email, password }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(typeof body.access_token).toBe('string');
    expect(typeof body.refresh_token).toBe('string');
    expect(body.user).toEqual({ id: user.id, email: user.email, fullName: user.fullName, username: user.username });
  });

  it('401 INVALID_CREDENTIALS com senha errada', async () => {
    const { user } = await createUser({});
    const res = await POST({ request: loginRequest({ email: user.email, password: 'errada' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('INVALID_CREDENTIALS');
  });

  it('423 ACCOUNT_SUSPENDED pra conta suspensa', async () => {
    const { user } = await createUser({ status: 'suspended' });
    const password = 'Senha-Forte!123';
    const passwordHash = await hashPassword(password);
    await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id));

    const res = await POST({ request: loginRequest({ email: user.email, password }) });
    expect(res.status).toBe(423);
    const body = await res.json();
    expect(body.error).toBe('ACCOUNT_SUSPENDED');
  });

  it('400 quando falta email ou password', async () => {
    const res = await POST({ request: loginRequest({ email: 'a@b.com' }) });
    expect(res.status).toBe(400);
  });

  it('401 TWO_FACTOR_REQUIRED quando 2FA ativo e code ausente', async () => {
    const { user } = await createUser({});
    const password = 'Senha-Forte!123';
    const passwordHash = await hashPassword(password);
    await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    const secret = new OTPAuth.Secret({ size: 20 }).base32;
    const secretEnc = await encryptSigningKey(secret, ENC_KEY);
    await testDb.insert(twoFactor).values({ userId: user.id, secretEnc, enabled: true, verifiedAt: new Date(), updatedAt: new Date() });

    const res = await POST({ request: loginRequest({ email: user.email, password }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('TWO_FACTOR_REQUIRED');
  });

  it('401 TWO_FACTOR_REQUIRED quando 2FA ativo e code errado (mesmo mapeamento que code ausente)', async () => {
    const { user } = await createUser({});
    const password = 'Senha-Forte!123';
    const passwordHash = await hashPassword(password);
    await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    const secret = new OTPAuth.Secret({ size: 20 }).base32;
    const secretEnc = await encryptSigningKey(secret, ENC_KEY);
    await testDb.insert(twoFactor).values({ userId: user.id, secretEnc, enabled: true, verifiedAt: new Date(), updatedAt: new Date() });

    const res = await POST({ request: loginRequest({ email: user.email, password, twoFactorCode: '000000' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('TWO_FACTOR_REQUIRED');
  });

  it('429 RATE_LIMITED após 5 tentativas falhas em 15min', async () => {
    const { user } = await createUser({});
    for (let i = 0; i < 5; i++) {
      const res = await POST({ request: loginRequest({ email: user.email, password: 'errada' }) });
      expect(res.status).toBe(401);
    }
    const res = await POST({ request: loginRequest({ email: user.email, password: 'errada' }) });
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('RATE_LIMITED');
  });
});
