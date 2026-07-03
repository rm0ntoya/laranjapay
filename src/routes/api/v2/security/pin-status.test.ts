import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { users } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { setSecurityKey } from '@/services/security-key';
import { Route } from './pin-status';

const PASSWORD = 'Senha-Forte!123';
const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { GET: (ctx: { request: Request }) => Promise<Response> };
const GET = handlers.GET;

function req(token?: string) {
  return new Request('http://localhost/api/v2/security/pin-status', {
    method: 'GET',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
}

async function createMobileUser(overrides: Parameters<typeof createUser>[0] = {}) {
  const { user, conta } = await createUser(overrides);
  const passwordHash = await hashPassword(PASSWORD);
  const [updated] = await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id)).returning();
  const token = await signMobileAccessToken(updated.id);
  return { user: updated, conta, token };
}

describe('GET /api/v2/security/pin-status', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await GET({ request: req() });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await GET({ request: req(accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('pin_set: false quando o usuário ainda não configurou PIN', async () => {
    const { token } = await createMobileUser();
    const res = await GET({ request: req(token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.pin_set).toBe(false);
  });

  it('pin_set: true quando o usuário já configurou PIN', async () => {
    const { user, token } = await createMobileUser();
    await setSecurityKey(testDb, user.id, '246810');
    const res = await GET({ request: req(token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.pin_set).toBe(true);
  });
});
