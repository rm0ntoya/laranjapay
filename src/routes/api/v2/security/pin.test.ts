import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { users } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { setSecurityKey, verifySecurityKey, MAX_KEY_ATTEMPTS } from '@/services/security-key';
import { Route } from './pin';

const PASSWORD = 'Senha-Forte!123';
const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown, token?: string) {
  return new Request('http://localhost/api/v2/security/pin', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function createMobileUser(overrides: Parameters<typeof createUser>[0] = {}) {
  const { user, conta } = await createUser(overrides);
  const passwordHash = await hashPassword(PASSWORD);
  const [updated] = await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id)).returning();
  const token = await signMobileAccessToken(updated.id);
  return { user: updated, conta, token };
}

describe('POST /api/v2/security/pin', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await POST({ request: req({ pin: '246810' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await POST({ request: req({ pin: '246810' }, accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('400 quando pin ausente', async () => {
    const { token } = await createMobileUser();
    const res = await POST({ request: req({}, token) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('cria o PIN quando ainda não existe, sem exigir currentPin', async () => {
    const { user, token } = await createMobileUser();
    const res = await POST({ request: req({ pin: '246810' }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('resposta de sucesso nunca ecoa o PIN', async () => {
    const { token } = await createMobileUser();
    const res = await POST({ request: req({ pin: '246810' }, token) });
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain('246810');
  });

  it('422 INVALID_PIN_FORMAT para PIN com formato inválido', async () => {
    const { token } = await createMobileUser();
    const res = await POST({ request: req({ pin: '123' }, token) });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('INVALID_PIN_FORMAT');
  });

  it('422 INVALID_PIN_FORMAT para PIN trivial (fraco)', async () => {
    const { token } = await createMobileUser();
    const res = await POST({ request: req({ pin: '123456' }, token) });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('INVALID_PIN_FORMAT');
  });

  it('troca o PIN quando já existe e currentPin está correto', async () => {
    const { user, token } = await createMobileUser();
    await setSecurityKey(testDb, user.id, '246810');
    const res = await POST({ request: req({ pin: '135790', currentPin: '246810' }, token) });
    expect(res.status).toBe(200);
    expect(await verifySecurityKey(testDb, user.id, '135790')).toBe(true);
  });

  it('401 INVALID_SECURITY_KEY quando já existe PIN e currentPin está ausente', async () => {
    const { user, token } = await createMobileUser();
    await setSecurityKey(testDb, user.id, '246810');
    const res = await POST({ request: req({ pin: '135790' }, token) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('INVALID_SECURITY_KEY');
    // PIN antigo continua valendo
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('401 INVALID_SECURITY_KEY quando já existe PIN e currentPin está errado', async () => {
    const { user, token } = await createMobileUser();
    await setSecurityKey(testDb, user.id, '246810');
    const res = await POST({ request: req({ pin: '135790', currentPin: '999999' }, token) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('INVALID_SECURITY_KEY');
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('401 SECURITY_KEY_LOCKED após esgotar tentativas de currentPin', async () => {
    const { user, token } = await createMobileUser();
    await setSecurityKey(testDb, user.id, '246810');
    for (let i = 0; i < MAX_KEY_ATTEMPTS; i++) {
      await verifySecurityKey(testDb, user.id, '999999').catch(() => {});
    }
    const res = await POST({ request: req({ pin: '135790', currentPin: '246810' }, token) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('SECURITY_KEY_LOCKED');
  });
});
