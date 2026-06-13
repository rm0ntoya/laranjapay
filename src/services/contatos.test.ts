import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { DomainError, NotFoundError } from '@/src/lib/errors';
import { listarContatos, salvarContato, atualizarContato, excluirContato } from './contatos';

describe('contatos', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lists no contacts for a new user', async () => {
    const { user } = await createUser();
    expect(await listarContatos(testDb, user.id)).toEqual([]);
  });

  it('creates a contact and lists it', async () => {
    const { user } = await createUser();
    const c = await salvarContato(testDb, user.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: 'Banco X' });
    expect(c.nome).toBe('Maria');

    const list = await listarContatos(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].pixKey).toBe('maria@example.com');
  });

  it('merges (upserts) when saving a contact with a pixKey already saved for the user', async () => {
    const { user } = await createUser();
    await salvarContato(testDb, user.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });
    await salvarContato(testDb, user.id, { nome: 'Maria Silva', pixKey: 'maria@example.com', pixKeyType: 'email', banco: 'Banco Y' });

    const list = await listarContatos(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].nome).toBe('Maria Silva');
    expect(list[0].banco).toBe('Banco Y');
  });

  it('scopes contacts per user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    await salvarContato(testDb, u1.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    expect(await listarContatos(testDb, u2.id)).toEqual([]);
  });

  it('rejects an empty nome', async () => {
    const { user } = await createUser();
    await expect(salvarContato(testDb, user.id, { nome: '  ', pixKey: 'x@y.com', pixKeyType: 'email', banco: null }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects an empty pixKey', async () => {
    const { user } = await createUser();
    await expect(salvarContato(testDb, user.id, { nome: 'X', pixKey: '  ', pixKeyType: 'email', banco: null }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects an invalid pixKeyType', async () => {
    const { user } = await createUser();
    await expect(salvarContato(testDb, user.id, { nome: 'X', pixKey: 'x@y.com', pixKeyType: 'bogus' as never, banco: null }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('updates nome/banco of an existing contact', async () => {
    const { user } = await createUser();
    const c = await salvarContato(testDb, user.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    const updated = await atualizarContato(testDb, user.id, c.id, { nome: 'Maria S.', banco: 'Banco Z' });
    expect(updated.nome).toBe('Maria S.');
    expect(updated.banco).toBe('Banco Z');
  });

  it('throws NotFoundError when updating a contact owned by another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const c = await salvarContato(testDb, u1.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    await expect(atualizarContato(testDb, u2.id, c.id, { nome: 'Hack' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deletes a contact', async () => {
    const { user } = await createUser();
    const c = await salvarContato(testDb, user.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    await excluirContato(testDb, user.id, c.id);
    expect(await listarContatos(testDb, user.id)).toEqual([]);
  });

  it('throws NotFoundError when deleting a contact owned by another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const c = await salvarContato(testDb, u1.id, { nome: 'Maria', pixKey: 'maria@example.com', pixKeyType: 'email', banco: null });

    await expect(excluirContato(testDb, u2.id, c.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});
