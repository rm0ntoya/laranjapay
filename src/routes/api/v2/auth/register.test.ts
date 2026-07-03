import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { Route } from './register';

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown) {
  return new Request('http://localhost/api/v2/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/v2/auth/register', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => { await truncateAll(); });

  it('201 com user_id e verification_required:true no cadastro válido', async () => {
    const res = await POST({ request: req({ email: 'novo@test.com', password: 'Senha-Forte!123', fullName: 'Fulano', cpf: '52998224725' }) });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(typeof body.user_id).toBe('string');
    expect(body.verification_required).toBe(true);

    const [u] = await testDb.select().from(users).where(eq(users.id, body.user_id));
    expect(u).toBeDefined();
  });

  it('409 EMAIL_IN_USE pra email duplicado', async () => {
    await POST({ request: req({ email: 'dup@test.com', password: 'Senha-Forte!123', cpf: '52998224725' }) });
    const res = await POST({ request: req({ email: 'dup@test.com', password: 'Senha-Forte!123', cpf: '11144477735' }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('EMAIL_IN_USE');
  });

  it('409 CPF_IN_USE pra CPF duplicado', async () => {
    await POST({ request: req({ email: 'a@test.com', password: 'Senha-Forte!123', cpf: '52998224725' }) });
    const res = await POST({ request: req({ email: 'b@test.com', password: 'Senha-Forte!123', cpf: '52998224725' }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('CPF_IN_USE');
  });

  it('422 WEAK_PASSWORD pra senha curta', async () => {
    const res = await POST({ request: req({ email: 'fraca@test.com', password: '123', cpf: '52998224725' }) });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe('WEAK_PASSWORD');
  });

  it('400 quando falta campo obrigatório', async () => {
    const res = await POST({ request: req({ email: 'a@test.com' }) });
    expect(res.status).toBe(400);
  });
});
