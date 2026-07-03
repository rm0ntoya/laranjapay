import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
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
    expect(body.data.wallets.onlyup).toEqual({ label: 'PIX Principal', available: 100 });
    expect(body.data.wallets.ggpix).toEqual({ label: 'PIX Plus', available: 23.45 });
  });

  it('401 sem token', async () => {
    const res = await GET({ request: new Request('http://localhost/api/v2/balance') });
    expect(res.status).toBe(401);
  });
});
