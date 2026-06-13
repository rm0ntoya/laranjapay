import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { DomainError } from '@/src/lib/errors';
import { listarTickets, criarTicket } from './suporte';

describe('suporte', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lists no tickets for a new user', async () => {
    const { user } = await createUser();
    expect(await listarTickets(testDb, user.id)).toEqual([]);
  });

  it('creates a ticket with status aberto and lists it', async () => {
    const { user } = await createUser();
    const t = await criarTicket(testDb, user.id, { assunto: 'Não recebi um PIX', descricao: 'Enviei R$ 50 e não apareceu no extrato.' });
    expect(t.assunto).toBe('Não recebi um PIX');
    expect(t.status).toBe('aberto');

    const list = await listarTickets(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(t.id);
  });

  it('lists tickets most-recent-first', async () => {
    const { user } = await createUser();
    const t1 = await criarTicket(testDb, user.id, { assunto: 'Primeiro', descricao: 'desc 1' });
    const t2 = await criarTicket(testDb, user.id, { assunto: 'Segundo', descricao: 'desc 2' });

    const list = await listarTickets(testDb, user.id);
    expect(list.map((t) => t.id)).toEqual([t2.id, t1.id]);
  });

  it('scopes tickets per user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    await criarTicket(testDb, u1.id, { assunto: 'Assunto', descricao: 'Descrição' });

    expect(await listarTickets(testDb, u2.id)).toEqual([]);
  });

  it('rejects an empty assunto', async () => {
    const { user } = await createUser();
    await expect(criarTicket(testDb, user.id, { assunto: '  ', descricao: 'Descrição válida' }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects an empty descricao', async () => {
    const { user } = await createUser();
    await expect(criarTicket(testDb, user.id, { assunto: 'Assunto válido', descricao: '  ' }))
      .rejects.toBeInstanceOf(DomainError);
  });
});
