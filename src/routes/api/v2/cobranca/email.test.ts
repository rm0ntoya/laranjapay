import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { users, cobrancas } from '@/db/schema';
import { Route } from './email';

vi.mock('@/lib/email/send', () => ({
  sendCobrancaEmail: vi.fn().mockResolvedValue(undefined),
}));

const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown, token?: string) {
  return new Request('http://localhost/api/v2/cobranca/email', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function verifiedMobileUser() {
  const { user } = await createUser({});
  await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
  const token = await signMobileAccessToken(user.id);
  return { user, token };
}

describe('POST /api/v2/cobranca/email', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    process.env.APP_URL = 'https://app.test';
  });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });

  it('401 sem token', async () => {
    const res = await POST({ request: req({ amount: 10, recipient_email: 'a@b.com' }) });
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
    const res = await POST({ request: req({ amount: 10, recipient_email: 'a@b.com' }, accessToken) });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('FORBIDDEN');
  });

  it('422 INVALID_AMOUNT quando amount ausente ou não positivo', async () => {
    const { token } = await verifiedMobileUser();
    const res = await POST({ request: req({ recipient_email: 'a@b.com' }, token) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_AMOUNT');
  });

  it('400 MISSING_REQUIRED_FIELD quando recipient_email ausente', async () => {
    const { token } = await verifiedMobileUser();
    const res = await POST({ request: req({ amount: 10 }, token) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('422 INVALID_WALLET quando wallet inválida', async () => {
    const { token } = await verifiedMobileUser();
    const res = await POST({ request: req({ amount: 10, recipient_email: 'a@b.com', wallet: 'bogus' }, token) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_WALLET');
  });

  it('403 NOT_VERIFIED quando usuário não está verificado', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    const token = await signMobileAccessToken(user.id);
    const res = await POST({ request: req({ amount: 10, recipient_email: 'a@b.com' }, token) });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('NOT_VERIFIED');
  });

  it('200 — cria a cobrança, envia o email, e devolve o shape esperado', async () => {
    const { token } = await verifiedMobileUser();
    const res = await POST({ request: req({
      amount: 100, recipient_email: 'cliente@ex.com', description: 'Pedido X', wallet: 'onlyup',
    }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.amount).toBe(100);
    expect(body.recipient_email).toBe('cliente@ex.com');
    expect(body.description).toBe('Pedido X');
    expect(body.status).toBe('pending');
    expect(body.email_sent).toBe(true);
    expect(typeof body.id).toBe('string');

    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, body.id));
    expect(row.recipientEmail).toBe('cliente@ex.com');
  });

  it('429 RATE_LIMITED na segunda chamada dentro de 5 min', async () => {
    const { token } = await verifiedMobileUser();
    const first = await POST({ request: req({ amount: 10, recipient_email: 'a@b.com' }, token) });
    expect(first.status).toBe(200);

    const second = await POST({ request: req({ amount: 10, recipient_email: 'a@b.com' }, token) });
    expect(second.status).toBe(429);
    expect((await second.json()).error).toBe('RATE_LIMITED');
  });
});
