import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { Route } from './profile';

const handlers = Route.options.server!.handlers as unknown as { GET: (ctx: { request: Request }) => Promise<Response> };
const GET = handlers.GET;

const ENC_KEY = 'a'.repeat(64); // 32 bytes hex

function profileRequest(accessToken: string) {
  return new Request('http://localhost/api/v2/profile', {
    method: 'GET',
    headers: { authorization: `Bearer ${accessToken}` },
  });
}

describe('GET /api/v2/profile', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token', async () => {
    const res = await GET({ request: new Request('http://localhost/api/v2/profile') });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('api_app: retorna o perfil do usuário dono do app, com CPF mascarado', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['profile.read'],
    });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await GET({ request: profileRequest(accessToken) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.email).toBe(user.email);
    expect(body.data.status).toBe('active');
    expect(body.data.kyc_status).toBe('approved');
    expect(body.data.document).toMatch(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/);
  });

  it('api_app: 403 sem scope profile.read', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await GET({ request: profileRequest(accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('mobile: JWT válido retorna o perfil do próprio usuário, sem checagem de scope', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);

    const res = await GET({ request: profileRequest(token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.email).toBe(user.email);
  });

  it('mobile: não vaza perfil de outro usuário — cada JWT vê só o seu', async () => {
    const { user: userA } = await createUser({});
    const { user: userB } = await createUser({});
    const tokenA = await signMobileAccessToken(userA.id);
    const tokenB = await signMobileAccessToken(userB.id);

    const resA = await GET({ request: profileRequest(tokenA) });
    const resB = await GET({ request: profileRequest(tokenB) });
    const bodyA = await resA.json();
    const bodyB = await resB.json();

    expect(bodyA.data.email).toBe(userA.email);
    expect(bodyB.data.email).toBe(userB.email);
    expect(bodyA.data.email).not.toBe(bodyB.data.email);
  });

  it('mobile: não gera linha em api_request_logs e não lança', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);

    const res = await GET({ request: profileRequest(token) });
    expect(res.status).toBe(200);

    await new Promise((r) => setTimeout(r, 20));

    const { apiRequestLogs } = await import('@/db/schema/api-request-logs');
    const rows = await testDb.select().from(apiRequestLogs);
    expect(rows).toHaveLength(0);
  });
});
