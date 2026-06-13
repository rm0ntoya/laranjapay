import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { criarNotificacao, listarNotificacoes, contarNaoLidas, marcarComoLida } from '@/src/services/notificacoes';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { NotFoundError } from '@/src/lib/errors';

describe('notificacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns empty list and zero unread for a user with no notifications', async () => {
    const { user } = await createUser();
    expect(await listarNotificacoes(testDb, user.id)).toEqual([]);
    expect(await contarNaoLidas(testDb, user.id)).toBe(0);
  });

  it('creates a notification unread by default and lists it', async () => {
    const { user } = await createUser();
    await criarNotificacao(testDb, user.id, { tipo: 'pix_recebido', titulo: 'PIX recebido', mensagem: 'Você recebeu um PIX.' });

    const list = await listarNotificacoes(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].lida).toBe(false);
    expect(list[0].tipo).toBe('pix_recebido');
    expect(await contarNaoLidas(testDb, user.id)).toBe(1);
  });

  it('lists most-recent-first', async () => {
    const { user } = await createUser();
    const n1 = await criarNotificacao(testDb, user.id, { tipo: 'pix_recebido', titulo: 'A', mensagem: 'a' });
    const n2 = await criarNotificacao(testDb, user.id, { tipo: 'pix_recebido', titulo: 'B', mensagem: 'b' });

    const list = await listarNotificacoes(testDb, user.id);
    expect(list.map((n) => n.id)).toEqual([n2.id, n1.id]);
  });

  it('marks a notification as read and decrements the unread count', async () => {
    const { user } = await createUser();
    const n = await criarNotificacao(testDb, user.id, { tipo: 'novo_login', titulo: 'Novo login', mensagem: 'Detectamos um novo login.' });

    const updated = await marcarComoLida(testDb, user.id, n.id);
    expect(updated.lida).toBe(true);
    expect(await contarNaoLidas(testDb, user.id)).toBe(0);
  });

  it('scopes notifications per user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    await criarNotificacao(testDb, u1.id, { tipo: 'pix_recebido', titulo: 'A', mensagem: 'a' });

    expect(await listarNotificacoes(testDb, u2.id)).toEqual([]);
    expect(await contarNaoLidas(testDb, u2.id)).toBe(0);
  });

  it('rejects marking as read a notification belonging to another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const n = await criarNotificacao(testDb, u1.id, { tipo: 'pix_recebido', titulo: 'A', mensagem: 'a' });

    await expect(marcarComoLida(testDb, u2.id, n.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects marking as read a nonexistent notification', async () => {
    const { user } = await createUser();
    await expect(marcarComoLida(testDb, user.id, '00000000-0000-0000-0000-000000000000')).rejects.toBeInstanceOf(NotFoundError);
  });
});
