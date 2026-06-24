// src/services/funnels/funnel-analytics.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, telegramContacts, funnelSales } from '@/db/schema';
import { criarFunnel } from './funnel.service';
import { topAssinantes } from './funnel-analytics.service';

let userId: string; let funnelId: string; let botId: string;
let cAna: string; let cBruno: string; let cCarla: string;

beforeAll(async () => { await ensureMigrated(); });
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser(); userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: 'F' })).id;
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning(); botId = b.id;
  const [a] = await testDb.insert(telegramContacts).values({ userId, botId, telegramUserId: '1', chatId: '1', firstName: 'Ana' }).returning(); cAna = a.id;
  const [bru] = await testDb.insert(telegramContacts).values({ userId, botId, telegramUserId: '2', chatId: '2', firstName: 'Bruno' }).returning(); cBruno = bru.id;
  const [car] = await testDb.insert(telegramContacts).values({ userId, botId, telegramUserId: '3', chatId: '3', firstName: null }).returning(); cCarla = car.id;
});

const now = () => new Date();
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000);

async function paidSale(contactId: string, totalCents: number, paidAt: Date) {
  await testDb.insert(funnelSales).values({
    userId, funnelId, botId, contactId, status: 'paid', source: 'main_plan',
    totalCents, subtotalCents: totalCents, itemsJson: [], paidAt, createdAt: paidAt, updatedAt: paidAt,
  } as never);
}

describe('funnel-analytics topAssinantes', () => {
  it('amount_spent: ordena DESC por soma de totalCents e agrupa por contato', async () => {
    await paidSale(cAna, 19900, now());
    await paidSale(cAna, 10000, now());      // Ana total = 299,00
    await paidSale(cBruno, 25000, now());    // Bruno = 250,00
    await paidSale(cCarla, 5000, now());     // Carla = 50,00
    const r = await topAssinantes(testDb, { funnelId, criteria: 'amount_spent', period: 'all_time', limit: 5 });
    expect(r.map((x) => x.contactId)).toEqual([cAna, cBruno, cCarla]);
    expect(r[0].value).toBe(29900);
    expect(r[0].name).toBe('Ana');
    expect(r[2].name).toBe('Cliente'); // fallback firstName null
  });

  it('purchase_count: conta vendas por contato', async () => {
    await paidSale(cAna, 1000, now());
    await paidSale(cAna, 1000, now());
    await paidSale(cAna, 1000, now());
    await paidSale(cBruno, 5000, now());
    const r = await topAssinantes(testDb, { funnelId, criteria: 'purchase_count', period: 'all_time', limit: 5 });
    expect(r[0].contactId).toBe(cAna);
    expect(r[0].value).toBe(3);
    expect(r[1].value).toBe(1);
  });

  it('period=daily exclui vendas antigas (filtra por paidAt)', async () => {
    await paidSale(cAna, 19900, now());        // recente
    await paidSale(cBruno, 50000, daysAgo(40)); // antiga
    const r = await topAssinantes(testDb, { funnelId, criteria: 'amount_spent', period: 'daily', limit: 5 });
    expect(r.map((x) => x.contactId)).toEqual([cAna]);
  });

  it('subscription_time: dias desde a primeira venda paga', async () => {
    await paidSale(cAna, 1000, daysAgo(10));
    await paidSale(cAna, 1000, daysAgo(2));
    const r = await topAssinantes(testDb, { funnelId, criteria: 'subscription_time', period: 'all_time', limit: 5 });
    expect(r[0].contactId).toBe(cAna);
    expect(r[0].value).toBeGreaterThanOrEqual(9);
    expect(r[0].value).toBeLessThanOrEqual(11);
  });

  it('respeita limit', async () => {
    await paidSale(cAna, 3000, now());
    await paidSale(cBruno, 2000, now());
    await paidSale(cCarla, 1000, now());
    const r = await topAssinantes(testDb, { funnelId, criteria: 'amount_spent', period: 'all_time', limit: 3 });
    expect(r.length).toBe(3);
  });
});
