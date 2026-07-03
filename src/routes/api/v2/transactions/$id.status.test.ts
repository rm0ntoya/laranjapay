import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { cobrancas, transacoes } from '@/db/schema';
import { Route } from './$id.status';

const handlers = Route.options.server!.handlers as unknown as {
  GET: (ctx: { request: Request; params: { id: string } }) => Promise<Response>;
};
const GET = handlers.GET;

function req(id: string, token?: string) {
  return {
    request: new Request(`http://localhost/api/v2/transactions/${id}/status`, {
      method: 'GET',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
    params: { id },
  };
}

async function mobileToken(userId: string) {
  return signMobileAccessToken(userId);
}

async function insertCobranca(userId: string, overrides: Partial<typeof cobrancas.$inferInsert> = {}) {
  const [cob] = await testDb.insert(cobrancas).values({
    userId,
    valorBaseCents: 10000,
    taxaCents: 250,
    liquidoCents: 9750,
    status: 'pending',
    expiresAt: new Date(Date.now() + 3600_000),
    ...overrides,
  }).returning();
  return cob;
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

describe('GET /api/v2/transactions/:id/status', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = 'a'.repeat(64);
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await GET(req(randomUUID()));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
    const res = await GET(req(randomUUID(), accessToken));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('404 para id em formato inválido de UUID', async () => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const res = await GET(req('not-a-uuid', token));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('NOT_FOUND');
  });

  it('404 para id inexistente (uuid válido, sem linha em nenhuma tabela)', async () => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const res = await GET(req(randomUUID(), token));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('NOT_FOUND');
  });

  it('status de cobrança própria: pending', async () => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const cob = await insertCobranca(user.id, { status: 'pending' });
    const res = await GET(req(cob.id, token));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.status).toBe('pending');
    expect(body.paid_at).toBeUndefined();
  });

  it('status de cobrança própria: paid, inclui paid_at', async () => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const paidAt = new Date('2026-01-01T12:00:00Z');
    const cob = await insertCobranca(user.id, { status: 'paid', paidAt });
    const res = await GET(req(cob.id, token));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('paid');
    expect(body.paid_at).toBe(paidAt.toISOString());
  });

  it('status de cobrança própria: expired', async () => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const cob = await insertCobranca(user.id, { status: 'expired' });
    const res = await GET(req(cob.id, token));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('expired');
  });

  it('404 (não 403) quando a cobrança existe mas é de outro usuário', async () => {
    const { user: owner } = await createUser({});
    const { user: other } = await createUser({});
    const token = await mobileToken(other.id);
    const cob = await insertCobranca(owner.id, { status: 'pending' });
    const res = await GET(req(cob.id, token));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('NOT_FOUND');
  });

  it.each([
    ['pending_payment', 'pending'],
    ['processing', 'processing'],
    ['confirmed', 'completed'],
    ['completed', 'completed'],
    ['failed', 'failed'],
    ['rejected', 'failed'],
    ['expired', 'expired'],
  ] as const)('status de transação (envio) própria: estado=%s -> status=%s', async (estado, expected) => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const tx = await insertTransacao(user.id, { estado });
    const res = await GET(req(tx.id, token));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe(expected);
  });

  it('404 (não 403) quando a transação existe mas é de outro usuário', async () => {
    const { user: owner } = await createUser({});
    const { user: other } = await createUser({});
    const token = await mobileToken(other.id);
    const tx = await insertTransacao(owner.id, { estado: 'completed' });
    const res = await GET(req(tx.id, token));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('NOT_FOUND');
  });

  it('transação (envio) não retorna paid_at', async () => {
    const { user } = await createUser({});
    const token = await mobileToken(user.id);
    const tx = await insertTransacao(user.id, { estado: 'completed' });
    const res = await GET(req(tx.id, token));
    const body = await res.json();
    expect(body.paid_at).toBeUndefined();
  });
});
