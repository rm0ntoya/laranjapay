import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarProduto, listarProdutos, atualizarProduto, arquivarProduto, criarOferta, atualizarOferta, listarOfertas, listarOfertasAtivas } from './product';

describe('product service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria produto sem preço, com Offer Padrão pendente', async () => {
    const { user } = await createUser({});
    const { product, defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    expect(product.name).toBe('Curso');
    expect(defaultOffer.internalName).toBe('Padrão');
    expect(defaultOffer.priceCents).toBeNull();
    expect(defaultOffer.isActive).toBe(false);
  });

  it('lista produtos do usuário', async () => {
    const { user } = await createUser({});
    await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    const list = await listarProdutos(testDb, user.id);
    expect(list).toHaveLength(1);
  });

  it('não lista produtos de outro usuário', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    await criarProduto(testDb, { userId: a.id, name: 'A' });
    expect(await listarProdutos(testDb, b.id)).toHaveLength(0);
  });

  it('atualizar exige posse', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: a.id, name: 'A' });
    await expect(atualizarProduto(testDb, { userId: b.id, id: product.id, name: 'hack' })).rejects.toThrow();
  });

  it('arquivar remove da listagem', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    await arquivarProduto(testDb, { userId: user.id, id: product.id });
    expect(await listarProdutos(testDb, user.id)).toHaveLength(0);
  });

  it('criarOferta exige produto do usuário', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: a.id, name: 'A' });
    await expect(criarOferta(testDb, { userId: b.id, productId: product.id, internalName: 'X', priceCents: 1000 })).rejects.toThrow();
  });

  it('criarOferta rejeita billingType recurring', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    await expect(criarOferta(testDb, { userId: user.id, productId: product.id, internalName: 'X', priceCents: 1000, billingType: 'recurring' })).rejects.toThrow();
  });

  it('criarOferta com priceCents fica ativa', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    const o = await criarOferta(testDb, { userId: user.id, productId: product.id, internalName: 'Promo', priceCents: 5000 });
    expect(o.isActive).toBe(true);
  });

  it('atualizarOferta ativa ao preencher preço', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    const updated = await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 9900 });
    expect(updated.isActive).toBe(true);
    expect(updated.priceCents).toBe(9900);
  });

  it('listarOfertas retorna ofertas do produto', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    await criarOferta(testDb, { userId: user.id, productId: product.id, internalName: 'Promo', priceCents: 3000 });
    expect(await listarOfertas(testDb, user.id, product.id)).toHaveLength(2); // Padrão + Promo
  });

  it('listarOfertasAtivas só retorna ofertas ativas do usuário, com nome do produto', async () => {
    const { user } = await createUser({});
    const { product, defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso X' });
    await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 1000 });
    const ativas = await listarOfertasAtivas(testDb, user.id);
    expect(ativas).toHaveLength(1);
    expect(ativas[0].productName).toBe('Curso X');
  });

  it('atualizarOferta rejeita ativar oferta sem preço', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    await expect(atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, isActive: true })).rejects.toThrow();
  });
});
