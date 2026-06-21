import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarProduto, atualizarOferta } from './product';
import { criarLink } from './payment-link';
import { resolveCheckoutBySlug } from './checkout-resolver';

describe('checkout-resolver', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('link fixed/open retorna product e offer null', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 });
    const r = await resolveCheckoutBySlug(testDb, l.slug);
    expect(r.product).toBeNull();
    expect(r.offer).toBeNull();
  });

  it('link offer com oferta ativa resolve product+offer', async () => {
    const { user } = await createUser({});
    const { product, defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 5000 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    const r = await resolveCheckoutBySlug(testDb, l.slug);
    expect(r.product?.id).toBe(product.id);
    expect(r.offer?.id).toBe(defaultOffer.id);
  });

  it('oferta inativa (pendente) rejeita com OFFER_INACTIVE', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    // não preenche preço — defaultOffer continua isActive: false
    // criarLink exige offerId válido mas não checa isActive na criação (checagem é no checkout)
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    await expect(resolveCheckoutBySlug(testDb, l.slug)).rejects.toThrow('oferta indisponível');
  });

  it('slug inexistente lança NotFoundError', async () => {
    await expect(resolveCheckoutBySlug(testDb, 'naoexiste00')).rejects.toThrow('link não encontrado');
  });
});
