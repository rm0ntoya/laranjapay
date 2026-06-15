import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarNotificacao, listarNotificacoes, contarNaoLidas, marcarComoLida } from '@/services/notificacoes';
import { tempoRelativo } from './notificacoes.functions';

function toView(n: { id: string; titulo: string; mensagem: string; lida: boolean; createdAt: Date }) {
  return {
    id: n.id,
    titulo: n.titulo,
    mensagem: n.mensagem,
    tempo: tempoRelativo(n.createdAt),
    lida: n.lida,
  };
}

describe('notificacoes.functions (service-level behavior backing listarNotificacoesFn / contarNaoLidasFn / marcarLidaFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lists notifications mapped with a tempo string and lida boolean', async () => {
    const { user } = await createUser();

    const n1 = await criarNotificacao(testDb, user.id, { tipo: 'pix_in', titulo: 'PIX recebido', mensagem: 'Você recebeu R$ 10,00.' });
    const n2 = await criarNotificacao(testDb, user.id, { tipo: 'pix_out', titulo: 'PIX enviado', mensagem: 'Você enviou R$ 5,00.' });

    const list = await listarNotificacoes(testDb, user.id);
    const views = list.map(toView);

    expect(views).toContainEqual(toView(n1));
    expect(views).toContainEqual(toView(n2));
    for (const v of views) {
      expect(typeof v.tempo).toBe('string');
      expect(typeof v.lida).toBe('boolean');
    }
  });

  it('contarNaoLidas counts only unread notifications for the user', async () => {
    const { user } = await createUser();

    await criarNotificacao(testDb, user.id, { tipo: 'a', titulo: 'A', mensagem: 'msg a' });
    const n2 = await criarNotificacao(testDb, user.id, { tipo: 'b', titulo: 'B', mensagem: 'msg b' });
    await criarNotificacao(testDb, user.id, { tipo: 'c', titulo: 'C', mensagem: 'msg c' });

    expect(await contarNaoLidas(testDb, user.id)).toBe(3);

    await marcarComoLida(testDb, user.id, n2.id);

    expect(await contarNaoLidas(testDb, user.id)).toBe(2);
  });

  it('marcarComoLida flips lida to true for the owning user', async () => {
    const { user } = await createUser();

    const n = await criarNotificacao(testDb, user.id, { tipo: 'a', titulo: 'A', mensagem: 'msg a' });
    expect(n.lida).toBe(false);

    const updated = await marcarComoLida(testDb, user.id, n.id);
    expect(updated.lida).toBe(true);
  });

  it('anti-IDOR: user B cannot mark user A notification as read, and listing is scoped per user', async () => {
    const { user: userA } = await createUser();
    const { user: userB } = await createUser();

    const notifA = await criarNotificacao(testDb, userA.id, { tipo: 'a', titulo: 'A', mensagem: 'msg a' });

    // userB attempts to mark userA's notification as read
    await expect(marcarComoLida(testDb, userB.id, notifA.id)).rejects.toThrow();

    // notifA is still unread for userA
    const listA = await listarNotificacoes(testDb, userA.id);
    const found = listA.find((n) => n.id === notifA.id);
    expect(found).toBeDefined();
    expect(found?.lida).toBe(false);

    // userB's list does not include userA's notifications
    const listB = await listarNotificacoes(testDb, userB.id);
    expect(listB).toEqual([]);
  });
});
