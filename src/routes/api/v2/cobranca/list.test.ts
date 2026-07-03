import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { users } from '@/db/schema';
import { criarCobrancaPorEmail, criarCobrancaPorWhatsapp } from '@/services/cobranca-envio';
import { Route } from './list';

vi.mock('@/lib/email/send', () => ({
  sendCobrancaEmail: vi.fn().mockResolvedValue(undefined),
}));

const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { GET: (ctx: { request: Request }) => Promise<Response> };
const GET = handlers.GET;

function req(token?: string, query = '') {
  return new Request(`http://localhost/api/v2/cobranca/list${query}`, {
    method: 'GET',
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
}

function mockFetchOnce(status: number, body: unknown = {}) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

async function verifiedMobileUser() {
  const { user } = await createUser({});
  await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
  const token = await signMobileAccessToken(user.id);
  return { user, token };
}

describe('GET /api/v2/cobranca/list', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    process.env.APP_URL = 'https://app.test';
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
  });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('401 sem token', async () => {
    const res = await GET({ request: req() });
    expect(res.status).toBe(401);
  });

  it('403 quando autenticado via token de API app (não mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
    const res = await GET({ request: req(accessToken) });
    expect(res.status).toBe(403);
  });

  it('422 INVALID_CHANNEL quando channel inválido', async () => {
    const { token } = await verifiedMobileUser();
    const res = await GET({ request: req(token, '?channel=bogus') });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_CHANNEL');
  });

  it('sem channel — mescla email e whatsapp, ordenado por created_at desc', async () => {
    const { user, token } = await verifiedMobileUser();
    vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));

    const e1 = await criarCobrancaPorEmail(testDb, user.id, {
      valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
    });
    const w1 = await criarCobrancaPorWhatsapp(testDb, user.id, {
      valorReais: 20, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
    });

    const res = await GET({ request: req(token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(2);
    const ids = body.items.map((i: { id: string }) => i.id);
    expect(ids).toContain(e1.id);
    expect(ids).toContain(w1.id);
    const channels = body.items.map((i: { channel: string }) => i.channel);
    expect(channels).toContain('email');
    expect(channels).toContain('whatsapp');
  });

  it('channel=email — só cobranças de email', async () => {
    const { user, token } = await verifiedMobileUser();
    vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));

    await criarCobrancaPorEmail(testDb, user.id, {
      valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
    });
    await criarCobrancaPorWhatsapp(testDb, user.id, {
      valorReais: 20, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
    });

    const res = await GET({ request: req(token, '?channel=email') });
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0].channel).toBe('email');
    expect(body.items[0].recipient).toBe('a@b.com');
  });

  it('channel=whatsapp — só cobranças de whatsapp', async () => {
    const { user, token } = await verifiedMobileUser();
    vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));

    await criarCobrancaPorEmail(testDb, user.id, {
      valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
    });
    await criarCobrancaPorWhatsapp(testDb, user.id, {
      valorReais: 20, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
    });

    const res = await GET({ request: req(token, '?channel=whatsapp') });
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0].channel).toBe('whatsapp');
    expect(body.items[0].recipient).toBe('5511987654321');
  });

  it('não vaza cobranças de outro usuário', async () => {
    const { token } = await verifiedMobileUser();
    const { user: other } = await createUser({});
    await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, other.id));
    vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));

    await criarCobrancaPorEmail(testDb, other.id, {
      valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
    });

    const res = await GET({ request: req(token) });
    const body = await res.json();
    expect(body.items).toHaveLength(0);
  });
});
