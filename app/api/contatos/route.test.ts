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
import { GET, POST } from './route';

describe('/api/contatos', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function postReq(body: unknown) {
    return new Request('http://localhost/api/contatos', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  it('GET returns 401 when not authenticated', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('GET returns an empty list for a new user', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it('POST returns 401 when not authenticated', async () => {
    const res = await POST(postReq({ nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email' }));
    expect(res.status).toBe(401);
  });

  it('POST creates a contact, then GET lists it', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await POST(postReq({ nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: 'Banco X' }));
    expect(res.status).toBe(200);
    const created = await res.json();
    expect(created.nome).toBe('Maria');

    const list = await (await GET()).json();
    expect(list).toHaveLength(1);
    expect(list[0].pixKey).toBe('maria@example.com');
  });

  it('POST returns 400 for an invalid pixKeyType', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await POST(postReq({ nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'bogus' }));
    expect(res.status).toBe(400);
  });
});
