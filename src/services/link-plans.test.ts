import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { linkPlans, paymentLinks, users } from '@/db/schema';
import { eq } from 'drizzle-orm';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

async function seedUserAndLink() {
  const [u] = await testDb.insert(users).values({
    email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana',
  }).returning({ id: users.id });
  const [l] = await testDb.insert(paymentLinks).values({
    userId: u.id, slug: 'abc123', title: 'Teste', wallet: 'onlyup', status: 'active', checkoutTemplate: 'simples', priceMode: 'fixed',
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
