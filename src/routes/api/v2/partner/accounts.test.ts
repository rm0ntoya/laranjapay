import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { users } from '@/db/schema';
import { Route } from './accounts';

const handlers = Route.options.server!.handlers as unknown as {
  POST: (ctx: { request: Request }) => Promise<Response>;
};
const POST = handlers.POST;

// CPF válido de teste (dígitos verificadores corretos) — mesmo usado em partner-accounts.test.ts.
const CPF_OK = '52998224725';
const CPF_OK_2 = '11144477735';

const ENC_KEY = 'a'.repeat(64); // 32 bytes hex — exigido por createApp para cifrar a signingKey.

function req(body: unknown, token?: string) {
  return {
    request: new Request('http://localhost/api/v2/partner/accounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
  };
}

/** Cria um usuário com um app de API + token bearer válido, opcionalmente marcado como parceiro. */
async function setupCaller(partnerEnabled: boolean) {
  const { user } = await createUser({});
  if (partnerEnabled) {
    await testDb.update(users).set({ partnerEnabled: true }).where(eq(users.id, user.id));
  }
  // App de API "normal", sem scope dedicado — a Task 4 não exige scope especial, só
  // partnerEnabled na conta dona do app (verificado dentro do service, não no endpoint).
  const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App parceiro', scopes: [] });
  const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
  return { user, token: accessToken };
}

describe('POST /api/v2/partner/accounts', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token', async () => {
    const res = await POST(req({ email: 'a@ex.com', cpf: CPF_OK, full_name: 'Fulano' }));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('422 quando o dono do app não é parceiro habilitado (PARTNER_NOT_ENABLED)', async () => {
    const { token } = await setupCaller(false);
    const res = await POST(req({ email: 'novo@ex.com', cpf: CPF_OK, full_name: 'Novo Cliente' }, token));
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('PARTNER_NOT_ENABLED');
  });

  it('422 quando faltam campos obrigatórios (email/cpf/full_name)', async () => {
    const { token } = await setupCaller(true);
    const res = await POST(req({ email: 'novo@ex.com' }, token));
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('200 caminho feliz: cria conta, retorna api_credentials, NUNCA expõe setupToken', async () => {
    const { token } = await setupCaller(true);
    const res = await POST(req({ email: 'titular@ex.com', cpf: CPF_OK, full_name: 'Titular da Conta' }, token));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.success).toBe(true);
    expect(body.account.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(body.account.email).toBe('titular@ex.com');
    expect(body.account.username).toBeTruthy();
    expect(body.api_credentials.client_id).toBeTruthy();
    expect(body.api_credentials.client_secret).toBeTruthy();
    expect(body.api_credentials.signing_key).toBeTruthy();
    expect(body.request_id).toBeTruthy();
    expect(body.timestamp).toBeTruthy();

    // setupToken NUNCA pode vazar na resposta HTTP — verificação explícita em toda a árvore do JSON.
    const raw = JSON.stringify(body);
    expect(raw).not.toContain('setupToken');
    expect(raw).not.toContain('setup_token');
    expect(body.setupToken).toBeUndefined();
    expect(body.account.setupToken).toBeUndefined();
  });

  it('409 quando email já cadastrado', async () => {
    const { token } = await setupCaller(true);
    const first = await POST(req({ email: 'dup@ex.com', cpf: CPF_OK, full_name: 'Primeiro' }, token));
    expect(first.status).toBe(200);

    const second = await POST(req({ email: 'dup@ex.com', cpf: CPF_OK_2, full_name: 'Segundo' }, token));
    expect(second.status).toBe(409);
    const body = await second.json();
    expect(body.error).toBe('DUPLICATE_ACCOUNT');
  });
});
