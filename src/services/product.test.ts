import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarProduto, listarProdutos, atualizarProduto, arquivarProduto } from './product';

describe('product service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria e lista produtos do usuário', async () => {
    const { user } = await createUser({});
    await criarProduto(testDb, { userId: user.id, name: 'Curso', priceCents: 9900 });
    const list = await listarProdutos(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Curso');
  });

  it('rejeita preço <= 0', async () => {
    const { user } = await createUser({});
    await expect(criarProduto(testDb, { userId: user.id, name: 'X', priceCents: 0 })).rejects.toThrow();
  });

  it('não lista produtos de outro usuário', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    await criarProduto(testDb, { userId: a.id, name: 'A', priceCents: 100 });
    expect(await listarProdutos(testDb, b.id)).toHaveLength(0);
  });

  it('atualizar exige posse (não afeta produto de outro)', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    const p = await criarProduto(testDb, { userId: a.id, name: 'A', priceCents: 100 });
    await expect(atualizarProduto(testDb, { userId: b.id, id: p.id, name: 'hack' })).rejects.toThrow();
  });

  it('arquivar remove da listagem', async () => {
    const { user } = await createUser({});
    const p = await criarProduto(testDb, { userId: user.id, name: 'A', priceCents: 100 });
    await arquivarProduto(testDb, { userId: user.id, id: p.id });
    expect(await listarProdutos(testDb, user.id)).toHaveLength(0);
  });
});
