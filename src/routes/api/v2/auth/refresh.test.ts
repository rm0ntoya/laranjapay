import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { eq } from 'drizzle-orm';
import { mobileLogin } from '@/services/mobile-auth';
import { Route as RefreshRoute } from './refresh';
import { Route as LogoutRoute } from './logout';

const refreshHandlers = RefreshRoute.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const logoutHandlers = LogoutRoute.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const REFRESH = refreshHandlers.POST;
const LOGOUT = logoutHandlers.POST;

function jsonRequest(path: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function loggedInUser() {
  const { user } = await createUser({});
  const password = 'Senha-Forte!123';
  const passwordHash = await hashPassword(password);
  await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id));
  const result = await mobileLogin(testDb, { email: user.email, password });
  return { user, refreshToken: result.refreshToken };
}

describe('POST /api/v2/auth/refresh', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  it('200 com novo par, rotacionando o refresh token', async () => {
    const { refreshToken } = await loggedInUser();
    const res = await REFRESH({ request: jsonRequest('/api/v2/auth/refresh', { refresh_token: refreshToken }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.access_token).toBe('string');
    expect(typeof body.refresh_token).toBe('string');
    expect(body.refresh_token).not.toBe(refreshToken);

    // o token antigo não serve mais
    const res2 = await REFRESH({ request: jsonRequest('/api/v2/auth/refresh', { refresh_token: refreshToken }) });
    expect(res2.status).toBe(401);
  });

  it('401 pra refresh_token inválido', async () => {
    const res = await REFRESH({ request: jsonRequest('/api/v2/auth/refresh', { refresh_token: 'nao-existe' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('REFRESH_INVALID');
  });

  it('401 pra refresh_token revogado via /logout', async () => {
    const { refreshToken } = await loggedInUser();
    const resLogout = await LOGOUT({ request: jsonRequest('/api/v2/auth/logout', { refresh_token: refreshToken }) });
    expect(resLogout.status).toBe(200);

    const res = await REFRESH({ request: jsonRequest('/api/v2/auth/refresh', { refresh_token: refreshToken }) });
    expect(res.status).toBe(401);
  });

  it('400 sem refresh_token', async () => {
    const res = await REFRESH({ request: jsonRequest('/api/v2/auth/refresh', {}) });
    expect(res.status).toBe(400);
  });
});
