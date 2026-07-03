import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { users } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { Route } from './delete-account';

const PASSWORD = 'Senha-Forte!123';
const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown, token?: string) {
  return new Request('http://localhost/api/v2/auth/delete-account', {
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

describe('POST /api/v2/auth/delete-account', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await POST({ request: req({ password: PASSWORD }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await POST({ request: req({ password: PASSWORD }, accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('400 quando password ausente', async () => {
    const { token } = await createMobileUser({ saldo: 0 });
    const res = await POST({ request: req({}, token) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('MISSING_REQUIRED_FIELD');
  });

  it('401 INVALID_CREDENTIALS com senha errada', async () => {
    const { token } = await createMobileUser({ saldo: 0 });
    const res = await POST({ request: req({ password: 'senha-errada' }, token) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('INVALID_CREDENTIALS');
  });

  it('409 BALANCE_NOT_ZERO quando a conta tem saldo — conta permanece intacta', async () => {
    const { user, token } = await createMobileUser({ saldo: 5000 });
    const res = await POST({ request: req({ password: PASSWORD }, token) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('BALANCE_NOT_ZERO');

    const [unchanged] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(unchanged.status).toBe('active');
    expect(unchanged.email).toBe(user.email);
  });

  it('200 e anonimiza a conta quando saldo é zero e senha confere', async () => {
    const { user, token } = await createMobileUser({ saldo: 0 });
    const res = await POST({ request: req({ password: PASSWORD }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const [updated] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updated.status).toBe('suspended');
    expect(updated.email).toBe(`deleted+${user.id}@laranja.site`);
    expect(updated.fullName).toBe('Conta excluída');
  });
});
