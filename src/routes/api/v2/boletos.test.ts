import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { setWalletSettings } from '@/services/platform-settings';
import { Route } from './boletos';

vi.mock('@/lib/email/send', () => ({
  sendBoletoEmail: vi.fn().mockResolvedValue(undefined),
}));

// Rota usa o `db` singleton (src/db/client) — em teste ele aponta pro mesmo banco
// que testDb (DATABASE_URL_TEST), então factories e asserts enxergam as escritas.
const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(token: string | undefined, body: unknown) {
  return new Request('http://localhost/api/v2/boletos', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function appToken(scopes = ['boleto.manage']) {
  const { user } = await createUser({});
  const created = await createApp(testDb, { userId: user.id, name: 'test-app', scopes });
  const token = await issueToken(testDb, created.app.clientId, created.clientSecret);
  return { user, token: token.accessToken };
}

const PAYER = { name: 'Fulano Pagador', cpf_cnpj: '123.456.789-09', email: 'fulano@example.com' };
const FUTURE = '2030-01-15';

describe('POST /api/v2/boletos', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = 'a'.repeat(64);
    process.env.APP_URL = 'https://app.test';
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  it('401 sem token', async () => {
    const res = await POST({ request: req(undefined, { amount: 100 }) });
    expect(res.status).toBe(401);
  });

  it('403 sem scope boleto.manage', async () => {
    const { token } = await appToken(['pix.receive']);
    const res = await POST({ request: req(token, { amount: 100 }) });
    expect(res.status).toBe(403);
  });

  it('422 amount ausente ou inválido', async () => {
    const { token } = await appToken();
    const res = await POST({ request: req(token, { description: 'sem valor' }) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_AMOUNT');
  });

  it('422 due_date malformada', async () => {
    const { token } = await appToken();
    const res = await POST({ request: req(token, { amount: 100, due_date: '15/01/2030', payer: PAYER }) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_DUE_DATE');
  });

  it('422 payer incompleto (só email)', async () => {
    const { token } = await appToken();
    const res = await POST({ request: req(token, { amount: 100, payer: { email: 'x@y.com' } }) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('ASAAS_PAYER_INCOMPLETE');
  });

  it('cria boleto com payer completo', async () => {
    const { token } = await appToken();
    const res = await POST({ request: req(token, { amount: 149.9, description: 'Pedido 123', due_date: FUTURE, payer: PAYER }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.boleto_id).toBeTruthy();
    expect(json.status).toBe('pending');
    expect(json.amount).toBe(149.9);
    expect(json.due_date).toBe(FUTURE);
    expect(json.payer).toEqual({ name: 'Fulano Pagador', cpf_cnpj: '12345678909' });
    expect(json.payment_info.bank_slip_url).toContain(json.boleto_id);
  });

  it('sem payer + Cliente Fixo ON: usa dados do titular', async () => {
    const { user, token } = await appToken();
    await setWalletSettings(testDb, { asaasEnabled: true, asaasClienteFixoEnabled: true });
    const res = await POST({ request: req(token, { amount: 100 }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.payer.cpf_cnpj).toBe(user.cpf);
  });

  it('sem payer + Cliente Fixo OFF: 422 ASAAS_PAYER_REQUIRED', async () => {
    const { token } = await appToken();
    await setWalletSettings(testDb, { asaasEnabled: true, asaasClienteFixoEnabled: false });
    const res = await POST({ request: req(token, { amount: 100 }) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('ASAAS_PAYER_REQUIRED');
  });

  it('409 WALLET_DISABLED com carteira asaas desligada', async () => {
    const { token } = await appToken();
    await setWalletSettings(testDb, { asaasEnabled: false });
    const res = await POST({ request: req(token, { amount: 100, payer: PAYER }) });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('WALLET_DISABLED');
  });

  it('422 AMOUNT_BELOW_MIN pra valor abaixo do mínimo', async () => {
    const { token } = await appToken();
    const res = await POST({ request: req(token, { amount: 0.5, payer: PAYER }) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('AMOUNT_BELOW_MIN');
  });
});
