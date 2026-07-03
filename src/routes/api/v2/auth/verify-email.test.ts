import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { requestEmailCode } from '@/services/verification';
import { registerMobile } from '@/services/mobile-auth-flows';
import { Route } from './verify-email';

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown) {
  return new Request('http://localhost/api/v2/auth/verify-email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/v2/auth/verify-email', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('200 com o código correto', async () => {
    const { userId } = await registerMobile(testDb, { email: 'verify@test.com', password: 'Senha-Forte!123', cpf: '52998224725' });
    const { code } = await requestEmailCode(testDb, userId);

    const res = await POST({ request: req({ email: 'verify@test.com', code }) });
    expect(res.status).toBe(200);
    const [u] = await testDb.select().from(users).where(eq(users.id, userId));
    expect(u.emailVerified).toBe(true);
  });

  it('401 INVALID_CODE com código errado', async () => {
    await registerMobile(testDb, { email: 'wrong@test.com', password: 'Senha-Forte!123', cpf: '52998224725' });
    const res = await POST({ request: req({ email: 'wrong@test.com', code: '000000' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('INVALID_CODE');
  });

  it('400 quando falta campo obrigatório', async () => {
    const res = await POST({ request: req({ email: 'a@test.com' }) });
    expect(res.status).toBe(400);
  });
});
