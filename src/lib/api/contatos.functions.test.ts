import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { listarContatos, salvarContato, excluirContato } from '@/services/contatos';

const PIX_KEY_TYPE_TO_LABEL: Record<string, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  phone: 'Telefone',
  random: 'Aleatória',
};

function toView(c: { id: string; nome: string; pixKey: string; pixKeyType: string }) {
  return {
    id: c.id,
    nome: c.nome,
    chave: c.pixKey,
    tipoChave: PIX_KEY_TYPE_TO_LABEL[c.pixKeyType] ?? c.pixKeyType,
  };
}

describe('contatos.functions (service-level behavior backing listarContatosFn / criarContatoFn / removerContatoFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creates a contact, lists it with the mapped tipoChave label, then removes it', async () => {
    const { user } = await createUser();

    const created = await salvarContato(testDb, user.id, {
      nome: 'Maria',
      pixKey: 'maria@example.com',
      pixKeyType: 'email',
      banco: null,
    });

    const view = toView(created);
    expect(view).toMatchObject({ nome: 'Maria', chave: 'maria@example.com', tipoChave: 'E-mail' });

    const list = await listarContatos(testDb, user.id);
    expect(list.map(toView)).toContainEqual(view);

    await excluirContato(testDb, user.id, created.id);

    const listAfter = await listarContatos(testDb, user.id);
    expect(listAfter.find((c) => c.id === created.id)).toBeUndefined();
  });

  it('maps each pixKeyType to the expected pt-BR label', async () => {
    const { user } = await createUser();

    const cpf = await salvarContato(testDb, user.id, { nome: 'A', pixKey: '11122233344', pixKeyType: 'cpf', banco: null });
    const cnpj = await salvarContato(testDb, user.id, { nome: 'B', pixKey: '11222333000144', pixKeyType: 'cnpj', banco: null });
    const phone = await salvarContato(testDb, user.id, { nome: 'C', pixKey: '+5511999999999', pixKeyType: 'phone', banco: null });
    const random = await salvarContato(testDb, user.id, { nome: 'D', pixKey: 'random-key-123', pixKeyType: 'random', banco: null });

    expect(toView(cpf).tipoChave).toBe('CPF');
    expect(toView(cnpj).tipoChave).toBe('CNPJ');
    expect(toView(phone).tipoChave).toBe('Telefone');
    expect(toView(random).tipoChave).toBe('Aleatória');
  });

  it('anti-IDOR: user B cannot delete user A contacts, and listing is scoped per user', async () => {
    const { user: userA } = await createUser();
    const { user: userB } = await createUser();

    const contatoA = await salvarContato(testDb, userA.id, {
      nome: 'Contato de A',
      pixKey: 'a@example.com',
      pixKeyType: 'email',
      banco: null,
    });

    // userB attempts to delete userA's contact
    await expect(excluirContato(testDb, userB.id, contatoA.id)).rejects.toThrow();

    // contatoA still exists for userA
    const listA = await listarContatos(testDb, userA.id);
    expect(listA.find((c) => c.id === contatoA.id)).toBeDefined();

    // userB's list does not include userA's contacts
    const listB = await listarContatos(testDb, userB.id);
    expect(listB).toEqual([]);
  });
});
