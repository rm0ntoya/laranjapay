import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { registerPushToken } from '@/services/push';
import { userPushTokens } from '@/db/schema';
import { Route } from './$token';

const handlers = Route.options.server!.handlers as unknown as {
  DELETE: (ctx: { request: Request; params: { token: string } }) => Promise<Response>;
};
const DELETE = handlers.DELETE;

function req(rawToken: string, authToken?: string) {
  return {
    request: new Request(`http://localhost/api/v2/devices/${encodeURIComponent(rawToken)}`, {
      method: 'DELETE',
      headers: authToken ? { authorization: `Bearer ${authToken}` } : {},
    }),
    params: { token: encodeURIComponent(rawToken) },
  };
}

describe('DELETE /api/v2/devices/:token', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = 'a'.repeat(64);
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await DELETE(req('ExponentPushToken[abc]'));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const res = await DELETE(req('ExponentPushToken[abc]', accessToken));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('remove o token do usuário autenticado, decodificando os colchetes do path', async () => {
    const { user } = await createUser({});
    const token = await signMobileAccessToken(user.id);
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');

    const res = await DELETE(req('ExponentPushToken[abc]', token));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.userId, user.id));
    expect(rows).toHaveLength(0);
  });

  it('200 no-op quando o token pertence a outro usuário (não deleta)', async () => {
    const { user: owner } = await createUser({});
    const { user: other } = await createUser({});
    const otherToken = await signMobileAccessToken(other.id);
    await registerPushToken(testDb, owner.id, 'ExponentPushToken[abc]');

    const res = await DELETE(req('ExponentPushToken[abc]', otherToken));
    expect(res.status).toBe(200);

    const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.expoToken, 'ExponentPushToken[abc]'));
    expect(rows).toHaveLength(1);
  });
});
