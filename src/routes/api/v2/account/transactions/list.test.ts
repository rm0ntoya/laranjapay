import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { transacoes } from '@/db/schema';
import { Route } from './list';

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

const ENC_KEY = 'a'.repeat(64);

function listRequest(accessToken: string, body: unknown = {}) {
  return new Request('http://localhost/api/v2/account/transactions/list', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

async function insertTransacao(userId: string, overrides: Partial<typeof transacoes.$inferInsert> = {}) {
  const [tx] = await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_out',
    estado: 'processing',
    valorBaseCents: 10000,
    taxaCents: 250,
    liquidoCents: 10250,
    idempotencyKey: `test:${randomUUID()}`,
    ...overrides,
  }).returning();
  return tx;
}

describe('POST /api/v2/account/transactions/list', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token', async () => {
    const res = await POST({ request: new Request('http://localhost/api/v2/account/transactions/list', { method: 'POST' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('api_app: lista transações do usuário dono do app', async () => {
    const { user } = await createUser({});
    await insertTransacao(user.id, { estado: 'completed' });
    const { app, clientSecret } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['transactions.read'],
    });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await POST({ request: listRequest(accessToken) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(1);
    expect(body.pagination.total).toBe(1);
  });

  it('api_app: 403 sem scope transactions.read', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await POST({ request: listRequest(accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('mobile: JWT válido lista as transações do próprio usuário, sem checagem de scope', async () => {
    const { user } = await createUser({});
    await insertTransacao(user.id, { estado: 'completed' });
    await insertTransacao(user.id, { estado: 'pending_payment' });
    const token = await signMobileAccessToken(user.id);

    const res = await POST({ request: listRequest(token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(2);
    expect(body.pagination.total).toBe(2);
  });

  it('mobile: não vaza transações de outro usuário — cada JWT vê só as suas', async () => {
    const { user: userA } = await createUser({});
    const { user: userB } = await createUser({});
    await insertTransacao(userA.id, { estado: 'completed' });
    await insertTransacao(userB.id, { estado: 'completed' });
    await insertTransacao(userB.id, { estado: 'completed' });
    const tokenA = await signMobileAccessToken(userA.id);
    const tokenB = await signMobileAccessToken(userB.id);

    const resA = await POST({ request: listRequest(tokenA) });
    const resB = await POST({ request: listRequest(tokenB) });
    const bodyA = await resA.json();
    const bodyB = await resB.json();

    expect(bodyA.data).toHaveLength(1);
    expect(bodyB.data).toHaveLength(2);
  });

  it('mobile: não gera linha em api_request_logs e não lança', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);

    const res = await POST({ request: listRequest(token) });
    expect(res.status).toBe(200);

    await new Promise((r) => setTimeout(r, 20));

    const { apiRequestLogs } = await import('@/db/schema/api-request-logs');
    const rows = await testDb.select().from(apiRequestLogs);
    expect(rows).toHaveLength(0);
  });
});
