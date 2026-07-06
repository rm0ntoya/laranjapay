import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { Route } from './balance';

const handlers = Route.options.server!.handlers as unknown as { GET: (ctx: { request: Request }) => Promise<Response> };
const GET = handlers.GET;

const ENC_KEY = 'a'.repeat(64); // 32 bytes hex

function balanceRequest(accessToken: string) {
  return new Request('http://localhost/api/v2/balance', {
    method: 'GET',
    headers: { authorization: `Bearer ${accessToken}` },
  });
}

describe('GET /api/v2/balance', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  it('retorna available/pending/currency (retrocompatível) e wallets por carteira em reais', async () => {
    const { user } = await createUser({ saldo: 12345, saldoOnlyup: 10000, saldoGgpix: 2345 });
    const { app, clientSecret } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['balance.read'],
    });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await GET({ request: balanceRequest(accessToken) });
    expect(res.status).toBe(200);
    const body = await res.json();

    // campos existentes — retrocompatibilidade
    expect(body.success).toBe(true);
    expect(body.data.available).toBe(123.45);
    expect(body.data.pending).toBe(0);
    expect(body.data.currency).toBe('BRL');
    expect(typeof body.request_id).toBe('string');
    expect(typeof body.timestamp).toBe('string');

    // novo: saldo por carteira
    expect(body.data.wallets.principal).toEqual({ label: 'PIX Principal', available: 100 });
    expect(body.data.wallets.secundaria).toEqual({ label: 'PIX Plus', available: 23.45 });
  });

  it('401 sem token', async () => {
    const res = await GET({ request: new Request('http://localhost/api/v2/balance') });
    expect(res.status).toBe(401);
  });

  it('mobile: JWT válido retorna o saldo do próprio usuário', async () => {
    const { user } = await createUser({ saldo: 5000, saldoOnlyup: 5000, saldoGgpix: 0 });
    const token = await signMobileAccessToken(user.id);

    const res = await GET({ request: balanceRequest(token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.available).toBe(50);
  });

  it('mobile: não vaza saldo de outro usuário — cada JWT vê só o seu', async () => {
    const { user: userA } = await createUser({ saldo: 5000, saldoOnlyup: 5000, saldoGgpix: 0 });
    const { user: userB } = await createUser({ saldo: 9999, saldoOnlyup: 9999, saldoGgpix: 0 });
    const tokenA = await signMobileAccessToken(userA.id);
    const tokenB = await signMobileAccessToken(userB.id);

    const resA = await GET({ request: balanceRequest(tokenA) });
    const resB = await GET({ request: balanceRequest(tokenB) });
    const bodyA = await resA.json();
    const bodyB = await resB.json();

    expect(bodyA.data.available).toBe(50);
    expect(bodyB.data.available).toBe(99.99);
    expect(bodyA.data.available).not.toBe(bodyB.data.available);
  });

  it('mobile: não gera linha em api_request_logs (sem ApiApp pra atribuir) e não lança', async () => {
    const { user } = await createUser({ saldo: 100, saldoOnlyup: 100, saldoGgpix: 0 });
    const token = await signMobileAccessToken(user.id);

    const res = await GET({ request: balanceRequest(token) });
    expect(res.status).toBe(200);

    // dá um tick pro fire-and-forget (que nem deveria disparar pra mobile) resolver
    await new Promise((r) => setTimeout(r, 20));

    const { apiRequestLogs } = await import('@/db/schema/api-request-logs');
    const rows = await testDb.select().from(apiRequestLogs);
    expect(rows).toHaveLength(0);
  });
});
