import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { eq, and } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  telegramContacts,
  funnelBots,
  funnelSales,
  funnelJobs,
  funnelEvents,
  cobrancas,
} from "@/db/schema";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { createMockTelegram } from "@/lib/telegram/mock";
import { criarFunnel, atualizarStatus } from "./funnel.service";
import { atualizarConfig } from "./funnel-config.service";
import { fulfillPaidSale } from "./funnel-fulfillment.service";
import { processDueJobs } from "./funnel-jobs.service";
import { handleFunnelEvent } from "./funnel-runtime.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import type { NormalizedEvent } from "@/lib/telegram/types";

const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({ telegramFor: () => sharedMock }));

let userId: string;
let funnelId: string;
let botId: string;
let contactId: string;
let cobrancaId: string;

const SEQ_ID = "seq1";

beforeAll(async () => {
  await ensureMigrated();
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString("base64");
  process.env.TELEGRAM_FAKE = "1";
  delete process.env.GGPIXAPI_API_KEY;
});

beforeEach(async () => {
  await truncateAll();
  sharedMock.sent.length = 0;
  const { user } = await createUser();
  userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: "F" })).id;
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId,
      name: "B",
      tokenEncrypted: encryptSecret("1:TOK"),
      tokenMask: "****0",
      webhookSecret: "s",
      status: "active",
    })
    .returning();
  botId = b.id;
  await testDb.insert(funnelBots).values({ userId, funnelId, botId });
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "900", chatId: "900", firstName: "Bia" })
    .returning();
  contactId = c.id;

  const cfg = defaultFunnelConfig();
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [
    {
      id: "p1",
      name: "VIP",
      priceCents: 4990,
      duration: "monthly",
      buttonColor: "default",
      deliveryMode: "custom",
      delivery: { type: "external_link", externalUrl: "https://t.me/+vip" },
      customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: "random" },
    },
    {
      id: "up1",
      name: "Upsell VIP+",
      priceCents: 10000,
      duration: "monthly",
      buttonColor: "default",
      deliveryMode: "custom",
      delivery: { type: "external_link", externalUrl: "https://t.me/+vipplus" },
      customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: "random" },
    },
  ];
  cfg.upsell = {
    enabled: true,
    defaultDelivery: null,
    sequences: [
      {
        id: SEQ_ID,
        enabled: true,
        media: [],
        delayMinutes: 10,
        discountType: "percentage",
        discountValue: 50,
        message: "Oferta especial só pra você!",
        planIds: ["up1"],
        acceptButtonText: "Quero!",
        refuseButtonText: "Não, obrigado",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: null,
        repeatMaxTimes: 0,
      },
      {
        id: "seqDisabled",
        enabled: false,
        media: [],
        delayMinutes: 20,
        discountType: "percentage",
        discountValue: 30,
        message: "desligado",
        planIds: ["up1"],
        acceptButtonText: "Sim",
        refuseButtonText: "Não",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: null,
        repeatMaxTimes: 0,
      },
    ],
  };
  await atualizarConfig(testDb, userId, funnelId, cfg);
  await atualizarStatus(testDb, userId, funnelId, "active");

  const [cob] = await testDb
    .insert(cobrancas)
    .values({
      userId,
      valorBaseCents: 4990,
      taxaCents: 0,
      liquidoCents: 4990,
      status: "paid",
      expiresAt: new Date(Date.now() + 60000),
    })
    .returning();
  cobrancaId = cob.id;
  await testDb.insert(funnelSales).values({
    userId,
    funnelId,
    botId,
    contactId,
    source: "main_plan",
    planId: "p1",
    status: "pix_created",
    providerChargeId: cob.id,
    itemsJson: [{ id: "p1", type: "plan", name: "VIP", priceCents: 4990, quantity: 1 }],
    subtotalCents: 4990,
    totalCents: 4990,
  });
});

const cb = (data: string): NormalizedEvent => ({
  kind: "callback_query",
  telegramUserId: "900",
  chatId: "900",
  firstName: "Bia",
  lastName: null,
  username: "bia",
  languageCode: "pt",
  text: null,
  startParameter: null,
  callbackData: data,
  callbackQueryId: "q1",
});

describe("funnel upsell pós-pagamento", () => {
  it("após fulfillPaidSale, agenda 1 job upsell pendente para a sequência habilitada", async () => {
    await fulfillPaidSale(testDb, cobrancaId);
    const jobs = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    const upsellJobs = jobs.filter((j) => j.kind === "upsell");
    expect(upsellJobs.length).toBe(1);
    expect(upsellJobs[0].status).toBe("pending");
    expect((upsellJobs[0].payloadJson as { sequenceId?: string }).sequenceId).toBe(SEQ_ID);
    // scheduledAt ~ now + 10min
    const delta = upsellJobs[0].scheduledAt.getTime() - Date.now();
    expect(delta).toBeGreaterThan(9 * 60_000);
    expect(delta).toBeLessThan(11 * 60_000);
  });

  it("processDueJobs envia a sequência de upsell, loga upsell.sent e marca o job done", async () => {
    await fulfillPaidSale(testDb, cobrancaId);
    // força vencimento
    await testDb
      .update(funnelJobs)
      .set({ scheduledAt: new Date(Date.now() - 60_000) })
      .where(and(eq(funnelJobs.contactId, contactId), eq(funnelJobs.kind, "upsell")));

    sharedMock.sent.length = 0;
    const r = await processDueJobs(testDb);
    expect(r.processed).toBeGreaterThanOrEqual(1);

    const [job] = await testDb
      .select()
      .from(funnelJobs)
      .where(and(eq(funnelJobs.contactId, contactId), eq(funnelJobs.kind, "upsell")));
    expect(job.status).toBe("done");

    expect(sharedMock.sent.some((m) => m.text.includes("Oferta especial"))).toBe(true);
    const sentWithButtons = sharedMock.sent.find((m) => m.text.includes("Oferta especial"));
    expect(sentWithButtons?.buttons?.some((bt) => bt.value === `upsell_accept:${SEQ_ID}`)).toBe(
      true,
    );
    expect(sentWithButtons?.buttons?.some((bt) => bt.value === `upsell_refuse:${SEQ_ID}`)).toBe(
      true,
    );

    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === "upsell.sent")).toBe(true);
  });

  it("upsell_accept cria venda source=upsell pix_created com desconto da sequência", async () => {
    await handleFunnelEvent(testDb, { botId, ev: cb(`upsell_accept:${SEQ_ID}`) });
    const sales = await testDb
      .select()
      .from(funnelSales)
      .where(and(eq(funnelSales.funnelId, funnelId), eq(funnelSales.source, "upsell")));
    expect(sales.length).toBe(1);
    expect(sales[0].status).toBe("pix_created");
    // 10000 com 50% off = 5000
    expect(sales[0].subtotalCents).toBe(10000);
    expect(sales[0].totalCents).toBe(5000);
    expect(sales[0].providerChargeId).toBeTruthy();
    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === "upsell.accepted")).toBe(true);
  });

  it("upsell_refuse apenas loga recusa, sem criar venda", async () => {
    await handleFunnelEvent(testDb, { botId, ev: cb(`upsell_refuse:${SEQ_ID}`) });
    const sales = await testDb
      .select()
      .from(funnelSales)
      .where(and(eq(funnelSales.funnelId, funnelId), eq(funnelSales.source, "upsell")));
    expect(sales.length).toBe(0);
    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === "upsell.refused")).toBe(true);
  });
});
