import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarCupom, listarCupons, validateCoupon } from './coupon';

describe('coupon service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria cupom normalizando o código', async () => {
    const { user } = await createUser({});
    const c = await criarCupom(testDb, { userId: user.id, code: ' promo 10 ', discountType: 'percent', discountValue: 1000 });
    expect(c.code).toBe('PROMO10');
  });

  it('rejeita código duplicado do mesmo usuário', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'X', discountType: 'fixed', discountValue: 500 });
    await expect(criarCupom(testDb, { userId: user.id, code: 'x', discountType: 'fixed', discountValue: 500 }))
      .rejects.toThrow();
  });

  it('validateCoupon retorna desconto para cupom válido', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'OFF20', discountType: 'percent', discountValue: 2000 });
    const r = await validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'off20', baseCents: 10000 });
    expect(r.discountCents).toBe(2000);
  });

  it('validateCoupon lança para código inexistente', async () => {
    const { user } = await createUser({});
    await expect(validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'NOPE', baseCents: 1000 }))
      .rejects.toThrow();
  });

  it('validateCoupon lança para cupom expirado', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'OLD', discountType: 'fixed', discountValue: 100, expiresAt: new Date(Date.now() - 1000) });
    await expect(validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'OLD', baseCents: 1000 }))
      .rejects.toThrow();
  });

  it('validateCoupon lança para cupom esgotado', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'MAX', discountType: 'fixed', discountValue: 100, maxRedemptions: 0 });
    await expect(validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'MAX', baseCents: 1000 }))
      .rejects.toThrow();
  });

  it('lista cupons do usuário', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'A', discountType: 'fixed', discountValue: 100 });
    expect(await listarCupons(testDb, user.id)).toHaveLength(1);
  });
});
