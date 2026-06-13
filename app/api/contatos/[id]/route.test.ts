import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { salvarContato } from '@/src/services/contatos';
import { testDb } from '@/src/test/db';
import { PATCH, DELETE } from './route';

describe('/api/contatos/[id]', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function patchReq(body: unknown) {
    return new Request('http://localhost/api/contatos/x', {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }
  function ctx(id: string) {
    return { params: Promise.resolve({ id }) };
  }

  it('PATCH returns 401 when not authenticated', async () => {
    const res = await PATCH(patchReq({ nome: 'X' }), ctx('00000000-0000-0000-0000-000000000000'));
    expect(res.status).toBe(401);
  });

  it('PATCH updates nome/banco of an own contact', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    const c = await salvarContato(testDb, user.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    const res = await PATCH(patchReq({ nome: 'Maria S.', banco: 'Banco Z' }), ctx(c.id));
    expect(res.status).toBe(200);
    const updated = await res.json();
    expect(updated.nome).toBe('Maria S.');
    expect(updated.banco).toBe('Banco Z');
  });

  it('PATCH returns 404 for a contact owned by another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const c = await salvarContato(testDb, u1.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });
    sessionStore.userId = u2.id;

    const res = await PATCH(patchReq({ nome: 'Hack' }), ctx(c.id));
    expect(res.status).toBe(404);
  });

  it('DELETE returns 401 when not authenticated', async () => {
    const res = await DELETE(new Request('http://localhost/api/contatos/x', { method: 'DELETE' }), ctx('00000000-0000-0000-0000-000000000000'));
    expect(res.status).toBe(401);
  });

  it('DELETE removes an own contact', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    const c = await salvarContato(testDb, user.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    const res = await DELETE(new Request('http://localhost/api/contatos/x', { method: 'DELETE' }), ctx(c.id));
    expect(res.status).toBe(200);
  });

  it('DELETE returns 404 for a contact owned by another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const c = await salvarContato(testDb, u1.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });
    sessionStore.userId = u2.id;

    const res = await DELETE(new Request('http://localhost/api/contatos/x', { method: 'DELETE' }), ctx(c.id));
    expect(res.status).toBe(404);
  });
});
