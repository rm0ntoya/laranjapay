// src/services/funnels/funnel-analytics.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  telegramContacts,
  funnelSales,
  funnelEvents,
  funnelSubscriptions,
} from "@/db/schema";
import { criarFunnel } from "./funnel.service";
import { topAssinantes, funnelMetrics } from "./funnel-analytics.service";

let userId: string;
let funnelId: string;
let botId: string;
let cAna: string;
let cBruno: string;
let cCarla: string;

beforeAll(async () => {
  await ensureMigrated();
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: "F" })).id;
  const [b] = await testDb
    .insert(telegramBots)
    .values({ userId, name: "B", tokenEncrypted: "x", tokenMask: "****0", webhookSecret: "s" })
    .returning();
  botId = b.id;
  const [a] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "1", chatId: "1", firstName: "Ana" })
    .returning();
  cAna = a.id;
  const [bru] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "2", chatId: "2", firstName: "Bruno" })
    .returning();
  cBruno = bru.id;
  const [car] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "3", chatId: "3", firstName: null })
    .returning();
  cCarla = car.id;
});

const now = () => new Date();
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000);

async function paidSale(contactId: string, totalCents: number, paidAt: Date) {
  await testDb.insert(funnelSales).values({
    userId,
    funnelId,
    botId,
    contactId,
    status: "paid",
    source: "main_plan",
    totalCents,
    subtotalCents: totalCents,
    itemsJson: [],
    paidAt,
    createdAt: paidAt,
    updatedAt: paidAt,
  } as never);
}

describe("funnel-analytics topAssinantes", () => {
  it("amount_spent: ordena DESC por soma de totalCents e agrupa por contato", async () => {
    await paidSale(cAna, 19900, now());
    await paidSale(cAna, 10000, now()); // Ana total = 299,00
    await paidSale(cBruno, 25000, now()); // Bruno = 250,00
    await paidSale(cCarla, 5000, now()); // Carla = 50,00
    const r = await topAssinantes(testDb, {
      funnelId,
      criteria: "amount_spent",
      period: "all_time",
      limit: 5,
    });
    expect(r.map((x) => x.contactId)).toEqual([cAna, cBruno, cCarla]);
    expect(r[0].value).toBe(29900);
    expect(r[0].name).toBe("Ana");
    expect(r[2].name).toBe("Cliente"); // fallback firstName null
  });

  it("purchase_count: conta vendas por contato", async () => {
    await paidSale(cAna, 1000, now());
    await paidSale(cAna, 1000, now());
    await paidSale(cAna, 1000, now());
    await paidSale(cBruno, 5000, now());
    const r = await topAssinantes(testDb, {
      funnelId,
      criteria: "purchase_count",
      period: "all_time",
      limit: 5,
    });
    expect(r[0].contactId).toBe(cAna);
    expect(r[0].value).toBe(3);
    expect(r[1].value).toBe(1);
  });

  it("period=daily exclui vendas antigas (filtra por paidAt)", async () => {
    await paidSale(cAna, 19900, now()); // recente
    await paidSale(cBruno, 50000, daysAgo(40)); // antiga
    const r = await topAssinantes(testDb, {
      funnelId,
      criteria: "amount_spent",
      period: "daily",
      limit: 5,
    });
    expect(r.map((x) => x.contactId)).toEqual([cAna]);
  });

  it("subscription_time: dias desde a primeira venda paga", async () => {
    await paidSale(cAna, 1000, daysAgo(10));
    await paidSale(cAna, 1000, daysAgo(2));
    const r = await topAssinantes(testDb, {
      funnelId,
      criteria: "subscription_time",
      period: "all_time",
      limit: 5,
    });
    expect(r[0].contactId).toBe(cAna);
    expect(r[0].value).toBeGreaterThanOrEqual(9);
    expect(r[0].value).toBeLessThanOrEqual(11);
  });

  it("respeita limit", async () => {
    await paidSale(cAna, 3000, now());
    await paidSale(cBruno, 2000, now());
    await paidSale(cCarla, 1000, now());
    const r = await topAssinantes(testDb, {
      funnelId,
      criteria: "amount_spent",
      period: "all_time",
      limit: 3,
    });
    expect(r.length).toBe(3);
  });
});

describe("funnel-analytics funnelMetrics", () => {
  const from = () => daysAgo(7);
  const to = () => daysAgo(-1); // 1 dia no futuro, garante incluir "agora"

  it("agrega metricas basicas: 1 lead, 1 plan click, 1 venda paga, 1 assinatura ativa", async () => {
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      type: "telegram.start",
      createdAt: now(),
    } as never);
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      type: "plan.selected",
      createdAt: now(),
    } as never);
    await paidSale(cAna, 4990, now());
    await testDb.insert(funnelSubscriptions).values({
      userId,
      funnelId,
      contactId: cAna,
      planId: "p1",
      status: "active",
      currentPeriodEnd: daysAgo(-30),
    } as never);

    const m = await funnelMetrics(testDb, { userId, funnelId, from: from(), to: to() });
    expect(m.leads).toBe(1);
    expect(m.planClicks).toBe(1);
    expect(m.pixCreated).toBe(1);
    expect(m.pixPaid).toBe(1);
    expect(m.conversionRate).toBe(1);
    expect(m.revenueCents).toBe(4990);
    expect(m.avgTicketCents).toBe(4990);
    expect(m.activeSubscriptions).toBe(1);
    expect(m.expiredSubscriptions).toBe(0);
  });

  it("conta DISTINCT leads e pixCreated inclui pix_created/expired (nao cart)", async () => {
    // 2 starts do mesmo contato => 1 lead distinto
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      type: "telegram.start",
      createdAt: now(),
    } as never);
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      type: "telegram.start",
      createdAt: now(),
    } as never);
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cBruno,
      type: "telegram.start",
      createdAt: now(),
    } as never);
    // sales: 1 cart (ignorado), 1 pix_created, 1 expired, 1 paid => pixCreated=3
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      status: "cart",
      source: "main_plan",
      totalCents: 1000,
      itemsJson: [],
      createdAt: now(),
      updatedAt: now(),
    } as never);
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      status: "pix_created",
      source: "main_plan",
      totalCents: 1000,
      itemsJson: [],
      createdAt: now(),
      updatedAt: now(),
    } as never);
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId: cBruno,
      status: "expired",
      source: "main_plan",
      totalCents: 1000,
      itemsJson: [],
      createdAt: now(),
      updatedAt: now(),
    } as never);
    await paidSale(cBruno, 2000, now());

    const m = await funnelMetrics(testDb, { userId, funnelId, from: from(), to: to() });
    expect(m.leads).toBe(2);
    expect(m.pixCreated).toBe(3);
    expect(m.pixPaid).toBe(1);
    expect(m.conversionRate).toBe(0.5); // 1 paid / 2 leads
  });

  it("receita por origem usa valores exatos do enum source", async () => {
    await paidSale(cAna, 4990, now()); // main_plan
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      status: "paid",
      source: "upsell",
      totalCents: 3000,
      itemsJson: [],
      paidAt: now(),
      createdAt: now(),
      updatedAt: now(),
    } as never);
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      status: "paid",
      source: "downsell",
      totalCents: 1500,
      itemsJson: [],
      paidAt: now(),
      createdAt: now(),
      updatedAt: now(),
    } as never);
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      status: "paid",
      source: "pack",
      totalCents: 2500,
      itemsJson: [],
      paidAt: now(),
      createdAt: now(),
      updatedAt: now(),
    } as never);

    const m = await funnelMetrics(testDb, { userId, funnelId, from: from(), to: to() });
    expect(m.revenueCents).toBe(4990 + 3000 + 1500 + 2500);
    expect(m.upsellRevenueCents).toBe(3000);
    expect(m.downsellRevenueCents).toBe(1500);
    expect(m.packRevenueCents).toBe(2500);
    expect(m.orderBumpRevenueCents).toBe(0); // stub conhecido
  });

  it("avgTicketCents e conversionRate sao 0 quando nao ha dados", async () => {
    const m = await funnelMetrics(testDb, { userId, funnelId, from: from(), to: to() });
    expect(m.leads).toBe(0);
    expect(m.pixPaid).toBe(0);
    expect(m.conversionRate).toBe(0);
    expect(m.avgTicketCents).toBe(0);
    expect(m.revenueCents).toBe(0);
  });

  it("aplica filtro de periodo [from,to] em eventos e vendas", async () => {
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cAna,
      type: "telegram.start",
      createdAt: daysAgo(40),
    } as never); // fora
    await testDb.insert(funnelEvents).values({
      userId,
      funnelId,
      botId,
      contactId: cBruno,
      type: "telegram.start",
      createdAt: now(),
    } as never); // dentro
    await paidSale(cAna, 5000, daysAgo(40)); // fora da janela
    await paidSale(cBruno, 4990, now()); // dentro

    const m = await funnelMetrics(testDb, { userId, funnelId, from: from(), to: to() });
    expect(m.leads).toBe(1);
    expect(m.pixPaid).toBe(1);
    expect(m.revenueCents).toBe(4990);
  });

  it("snapshot de assinaturas conta active/expired sem filtro de periodo", async () => {
    await testDb.insert(funnelSubscriptions).values({
      userId,
      funnelId,
      contactId: cAna,
      planId: "p1",
      status: "active",
      currentPeriodEnd: daysAgo(-30),
    } as never);
    await testDb.insert(funnelSubscriptions).values({
      userId,
      funnelId,
      contactId: cBruno,
      planId: "p1",
      status: "expired",
      currentPeriodEnd: daysAgo(5),
    } as never);
    await testDb.insert(funnelSubscriptions).values({
      userId,
      funnelId,
      contactId: cCarla,
      planId: "p1",
      status: "cancelled",
      currentPeriodEnd: daysAgo(5),
    } as never);

    const m = await funnelMetrics(testDb, { userId, funnelId, from: from(), to: to() });
    expect(m.activeSubscriptions).toBe(1);
    expect(m.expiredSubscriptions).toBe(1);
  });

  it("multi-tenant guard: userId errado lanca", async () => {
    const { user: other } = await createUser();
    await expect(
      funnelMetrics(testDb, { userId: other.id, funnelId, from: from(), to: to() }),
    ).rejects.toThrow();
  });
});
