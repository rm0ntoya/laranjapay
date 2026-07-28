import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { linkPlans, paymentLinks, users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { validarPlanos, criarPlano, listarPlanos, substituirPlanos } from './link-plans';
import { DomainError } from '@/lib/errors';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

async function seedUserAndLink() {
  const [u] = await testDb.insert(users).values({
    email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana',
  }).returning({ id: users.id });
  const [l] = await testDb.insert(paymentLinks).values({
    userId: u.id, slug: 'abc123', title: 'Teste', wallet: 'onlyup', status: 'active', checkoutTemplate: 'simples',
  }).returning({ id: paymentLinks.id });
  return { userId: u.id, linkId: l.id };
}

describe('link_plans schema', () => {
  it('insere e lê um plano vinculado a um link', async () => {
    const { linkId } = await seedUserAndLink();
    await testDb.insert(linkPlans).values({
      linkId, priceMode: 'fixed', amountCents: 5000, isDefault: true, sortOrder: 0,
    });
    const rows = await testDb.select().from(linkPlans).where(eq(linkPlans.linkId, linkId));
    expect(rows).toHaveLength(1);
    expect(rows[0].amountCents).toBe(5000);
    expect(rows[0].isDefault).toBe(true);
  });
});

describe('validarPlanos', () => {
  it('template vitrine (creator) exige pelo menos 2 planos', () => {
    expect(() => validarPlanos('creator', [{}])).toThrow(DomainError);
  });
  it('template vitrine com 2+ planos passa', () => {
    expect(() => validarPlanos('creator', [{}, {}])).not.toThrow();
  });
  it('outros templates aceitam 1 plano só', () => {
    expect(() => validarPlanos('simples', [{}])).not.toThrow();
    expect(() => validarPlanos('formal', [{}])).not.toThrow();
    expect(() => validarPlanos('completo', [{}])).not.toThrow();
  });
  it('template vitrine rejeita plano com priceMode "open" (sem UI de valor no checkout)', () => {
    expect(() =>
      validarPlanos('creator', [{ priceMode: 'fixed' }, { priceMode: 'open' }]),
    ).toThrow(DomainError);
  });
  it('template vitrine com todos planos fixed passa', () => {
    expect(() =>
      validarPlanos('creator', [{ priceMode: 'fixed' }, { priceMode: 'fixed' }]),
    ).not.toThrow();
  });
  it('outros templates aceitam plano "open" normalmente', () => {
    expect(() => validarPlanos('simples', [{ priceMode: 'open' }])).not.toThrow();
  });
});

describe('criarPlano + listarPlanos', () => {
  it('cria um plano e lista ordenado por sortOrder', async () => {
    const { linkId, userId } = await seedUserAndLink();
    await criarPlano(testDb, { linkId, userId, name: 'VIP', priceMode: 'fixed', amountCents: 9900, isDefault: false, sortOrder: 1, deliveryType: 'none' });
    await criarPlano(testDb, { linkId, userId, name: 'Básico', priceMode: 'fixed', amountCents: 2900, isDefault: false, sortOrder: 0, deliveryType: 'none' });
    const planos = await listarPlanos(testDb, linkId);
    expect(planos.map((p) => p.name)).toEqual(['Básico', 'VIP']);
  });
});

describe('substituirPlanos', () => {
  it('apaga os planos antigos e recria com a nova lista', async () => {
    const { linkId, userId } = await seedUserAndLink();
    await criarPlano(testDb, { linkId, userId, name: 'Antigo', priceMode: 'fixed', amountCents: 1000, isDefault: true, sortOrder: 0, deliveryType: 'none' });
    await substituirPlanos(testDb, {
      linkId, userId,
      planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, isDefault: true, sortOrder: 0, deliveryType: 'none' }],
    });
    const planos = await listarPlanos(testDb, linkId);
    expect(planos).toHaveLength(1);
    expect(planos[0].amountCents).toBe(5000);
    expect(planos[0].name).toBeNull();
  });

  it('preserva lovableAccessDays ao resalvar um plano lovable_account sem mudar nada', async () => {
    const { linkId, userId } = await seedUserAndLink();
    await criarPlano(testDb, {
      linkId, userId, name: null, priceMode: 'fixed', amountCents: 10000,
      isDefault: true, sortOrder: 0, deliveryType: 'lovable_account', lovableAccessDays: 30,
    });
    await substituirPlanos(testDb, {
      linkId, userId,
      planos: [{
        name: null, priceMode: 'fixed', amountCents: 10000,
        isDefault: true, sortOrder: 0, deliveryType: 'lovable_account', lovableAccessDays: 30,
      }],
    });
    const planos = await listarPlanos(testDb, linkId);
    expect(planos).toHaveLength(1);
    expect(planos[0].lovableAccessDays).toBe(30);
  });
});
