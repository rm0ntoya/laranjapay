import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/session', () => ({
  getSession: async () => ({ userId: undefined as string | undefined, save: async () => {} }),
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { signup } from '@/src/services/auth';
import { listarNotificacoes } from '@/src/services/notificacoes';
import { POST } from './route';

describe('/api/auth/entrar', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  function postReq(body: unknown) {
    return new Request('http://localhost/api/auth/entrar', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  it('returns 401 for invalid credentials', async () => {
    const res = await POST(postReq({ email: 'nobody@example.com', password: 'wrong' }));
    expect(res.status).toBe(401);
  });

  it('logs in and creates a "novo_login" notification', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123', username: 'entrar_user' });

    const res = await POST(postReq({ email: 'a@b.com', password: 'Forte!123' }));
    expect(res.status).toBe(200);
    const { id } = await res.json();

    const notificacoes = await listarNotificacoes(testDb, id);
    expect(notificacoes.some(n => n.tipo === 'novo_login')).toBe(true);
  });
});
