import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { setWalletSettings } from '@/services/platform-settings';
import { criarBoleto } from '@/services/boleto';
import { getAsaasBoleto, getAsaasCustomers } from '@/lib/payments/instance';
import { boletoCobrancas } from '@/db/schema';
import { Route } from './boletos.$id';

vi.mock('@/lib/email/send', () => ({
  sendBoletoEmail: vi.fn().mockResolvedValue(undefined),
}));

const handlers = Route.options.server!.handlers as unknown as {
  DELETE: (ctx: { request: Request; params: { id: string } }) => Promise<Response>;
};
const DELETE = handlers.DELETE;

function req(token?: string) {
  return new Request('http://localhost/api/v2/boletos/x', {
    method: 'DELETE',
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
}

async function appToken(scopes = ['boleto.manage']) {
  const { user } = await createUser({});
  const created = await createApp(testDb, { userId: user.id, name: 'test-app', scopes });
  const token = await issueToken(testDb, created.app.clientId, created.clientSecret);
  return { user, token: token.accessToken };
}

async function criarBoletoDoUsuario(userId: string) {
  return criarBoleto(testDb, await getAsaasBoleto(), await getAsaasCustomers(), {
    userId,
    payerName: 'Fulano Pagador',
    payerCpfCnpj: '12345678909',
    valorCents: 10000,
    dueDate: '2030-01-15',
  });
}

describe('DELETE /api/v2/boletos/:id', () => {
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
    const res = await DELETE({ request: req(), params: { id: 'qualquer' } });
    expect(res.status).toBe(401);
  });

  it('403 sem scope boleto.manage', async () => {
    const { token } = await appToken(['pix.receive']);
    const res = await DELETE({ request: req(token), params: { id: 'qualquer' } });
    expect(res.status).toBe(403);
  });

  it('404 id não-uuid ou inexistente', async () => {
    const { token } = await appToken();
    expect((await DELETE({ request: req(token), params: { id: 'nao-uuid' } })).status).toBe(404);
    expect(
      (await DELETE({ request: req(token), params: { id: '00000000-0000-4000-8000-000000000000' } })).status,
    ).toBe(404);
  });

  it('404 boleto de OUTRO usuário (não vaza existência)', async () => {
    const { token } = await appToken();
    const { user: outro } = await createUser({});
    const boleto = await criarBoletoDoUsuario(outro.id);
    const res = await DELETE({ request: req(token), params: { id: boleto.id } });
    expect(res.status).toBe(404);
  });

  it('cancela boleto pendente do próprio usuário', async () => {
    const { user, token } = await appToken();
    const boleto = await criarBoletoDoUsuario(user.id);
    const res = await DELETE({ request: req(token), params: { id: boleto.id } });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.status).toBe('canceled');
    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.status).toBe('canceled');
  });

  it('409 INVALID_STATE ao cancelar boleto já cancelado', async () => {
    const { user, token } = await appToken();
    const boleto = await criarBoletoDoUsuario(user.id);
    await DELETE({ request: req(token), params: { id: boleto.id } });
    const res = await DELETE({ request: req(token), params: { id: boleto.id } });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('INVALID_STATE');
  });
});
