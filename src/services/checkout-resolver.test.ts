import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarLink } from './payment-link';
import { resolveCheckoutBySlug } from './checkout-resolver';

describe('checkout-resolver', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('resolve o link pelo slug', async () => {
    const { user } = await createUser({});
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const r = await resolveCheckoutBySlug(testDb, link.slug);
    expect(r.link.id).toBe(link.id);
  });

  it('slug inexistente lança NotFoundError', async () => {
    await expect(resolveCheckoutBySlug(testDb, 'naoexiste00')).rejects.toThrow('link não encontrado');
  });
});
