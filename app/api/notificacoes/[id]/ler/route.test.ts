import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { criarNotificacao } from '@/src/services/notificacoes';
import { POST } from './route';

describe('/api/notificacoes/[id]/ler', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function params(id: string) {
    return { params: Promise.resolve({ id }) };
  }
  function postReq() {
    return new Request('http://localhost/api/notificacoes/x/ler', { method: 'POST' });
  }

  it('POST returns 401 when not authenticated', async () => {
    const res = await POST(postReq(), params('00000000-0000-0000-0000-000000000000'));
    expect(res.status).toBe(401);
  });

  it('POST returns 404 for a notification that does not exist', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await POST(postReq(), params('00000000-0000-0000-0000-000000000000'));
    expect(res.status).toBe(404);
  });

  it('POST marks an own notification as read', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    const n = await criarNotificacao(testDb, user.id, { tipo: 'pix_recebido', titulo: 'PIX recebido', mensagem: 'Você recebeu um PIX.' });

    const res = await POST(postReq(), params(n.id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.lida).toBe(true);
  });

  it('POST returns 404 when marking another user\'s notification as read', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const n = await criarNotificacao(testDb, u1.id, { tipo: 'pix_recebido', titulo: 'PIX recebido', mensagem: 'Você recebeu um PIX.' });
    sessionStore.userId = u2.id;

    const res = await POST(postReq(), params(n.id));
    expect(res.status).toBe(404);
  });
});
