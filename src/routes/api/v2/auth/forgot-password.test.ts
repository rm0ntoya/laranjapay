import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { verificationCodes } from '@/db/schema';
import { registerMobile } from '@/services/mobile-auth-flows';
import { Route } from './forgot-password';

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown) {
  return new Request('http://localhost/api/v2/auth/forgot-password', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/v2/auth/forgot-password', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('200 quando a conta existe', async () => {
    await registerMobile(testDb, { email: 'existe@test.com', password: 'Senha-Forte!123', cpf: '52998224725' });
    const res = await POST({ request: req({ email: 'existe@test.com' }) });
    expect(res.status).toBe(200);
  });

  it('200 idêntico quando a conta NÃO existe — não vaza existência de conta', async () => {
    const res = await POST({ request: req({ email: 'naoexiste@test.com' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    const rows = await testDb.select().from(verificationCodes);
    expect(rows.length).toBe(0);
  });

  it('400 quando falta email', async () => {
    const res = await POST({ request: req({}) });
    expect(res.status).toBe(400);
  });
});
