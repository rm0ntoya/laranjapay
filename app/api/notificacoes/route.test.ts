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
import { GET } from './route';

describe('/api/notificacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('GET returns 401 when not authenticated', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('GET returns an empty list and naoLidas=0 for a new user', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [], naoLidas: 0 });
  });

  it('GET returns notifications and naoLidas count', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    await criarNotificacao(testDb, user.id, { tipo: 'pix_recebido', titulo: 'PIX recebido', mensagem: 'Você recebeu um PIX.' });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.naoLidas).toBe(1);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].tipo).toBe('pix_recebido');
  });
});
