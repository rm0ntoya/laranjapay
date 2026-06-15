import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { listarTickets, criarTicket } from '@/services/suporte';

describe('suporte.functions (service-level behavior backing listarTicketsFn / criarTicketFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creates a ticket and it appears in listarTickets for that user', async () => {
    const { user } = await createUser();

    const t = await criarTicket(testDb, user.id, { assunto: 'Não recebi um PIX', descricao: 'Enviei R$ 50 e não apareceu no extrato.' });

    const list = await listarTickets(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(t.id);
    expect(list[0].assunto).toBe('Não recebi um PIX');
    expect(list[0].status).toBe('aberto');
  });

  it('anti-IDOR: listarTickets for user B does not include user A tickets', async () => {
    const { user: userA } = await createUser();
    const { user: userB } = await createUser();

    await criarTicket(testDb, userA.id, { assunto: 'Assunto A', descricao: 'Descrição A' });

    const listA = await listarTickets(testDb, userA.id);
    expect(listA).toHaveLength(1);

    const listB = await listarTickets(testDb, userB.id);
    expect(listB).toEqual([]);
  });
});
