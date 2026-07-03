import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { Route } from './decode';

const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown, token?: string) {
  return new Request('http://localhost/api/v2/pix/decode', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function mobileUser() {
  const { user } = await createUser({});
  const token = await signMobileAccessToken(user.id);
  return { user, token };
}

describe('POST /api/v2/pix/decode', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    // Garante resolução pro mock da GGPix (sem rede real) — nenhum outro teste deste arquivo
    // deve depender de GGPIXAPI_API_KEY estar setado.
    delete process.env.GGPIXAPI_API_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await POST({ request: req({ emv: '00020126...' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
    const res = await POST({ request: req({ emv: '00020126...' }, accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('400 quando emv ausente', async () => {
    const { token } = await mobileUser();
    const res = await POST({ request: req({}, token) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('400 quando emv é string vazia', async () => {
    const { token } = await mobileUser();
    const res = await POST({ request: req({ emv: '   ' }, token) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('decodifica um copia-e-cola válido via mock da GGPix, mapeando DecodeResult -> contrato', async () => {
    const { token } = await mobileUser();
    const res = await POST({ request: req({ emv: '00020126580014br.gov.bcb.pix...' }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    // Fixture do mock (src/lib/payments/ggpix/mock.ts):
    // { beneficiaryName: 'Mock Beneficiário', city: 'SAO PAULO', amountCents: null,
    //   pixKey: 'mock@pix.com', institution: 'Mock Bank' }
    expect(body.key).toBe('mock@pix.com');
    expect(body.name).toBe('Mock Beneficiário');
    expect(body.amount).toBeUndefined(); // amountCents null no mock (PIX dinâmico sem valor fixo)
    expect(body.description).toBeUndefined(); // DecodeResult não tem campo de descrição
  });
});
