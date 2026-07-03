import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { userPushTokens } from '@/db/schema';
import { Route } from './index';

const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body?: unknown, token?: string) {
  return new Request('http://localhost/api/v2/devices', {
    method: 'POST',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe('POST /api/v2/devices', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await POST({ request: req({ expo_token: 'x' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await POST({ request: req({ expo_token: 'x' }, accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('400 quando expo_token está ausente', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);

    const res = await POST({ request: req({}, token) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('registra o token do usuário autenticado', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);

    const res = await POST({ request: req({ expo_token: 'ExponentPushToken[abc]', device_info: 'iPhone 15' }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].expoToken).toBe('ExponentPushToken[abc]');
    expect(rows[0].deviceInfo).toBe('iPhone 15');
  });

  it('não permite registrar token em nome de outro usuário — usa sempre authed.userId', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);

    // mesmo se o body tentasse mandar um user_id, o endpoint nunca lê isso do body
    const res = await POST({ request: req({ expo_token: 'ExponentPushToken[abc]', user_id: 'outro-id' }, token) });
    expect(res.status).toBe(200);

    const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.expoToken, 'ExponentPushToken[abc]'));
    expect(rows[0].userId).toBe(user.id);
  });
});
