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
import { handleFunnelEvent } from "./funnel-runtime.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import type { NormalizedEvent } from "@/lib/telegram/types";
import type { OfferSequenceConfig } from "@/domain/funnel/config-types";

const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({ telegramFor: () => sharedMock }));

let userId: string;
let funnelId: string;
let botId: string;
let contactId: string;
let cobrancaId: string;

const GEN_SEQ = "down-gen-1";
const PIX_SEQ = "down-pix-1";

const seq = (over: Partial<OfferSequenceConfig> & { id: string }): OfferSequenceConfig => ({
  enabled: true,
  media: [],
  delayMinutes: 10,
  discountType: "percentage",
  discountValue: 50,
  message: "Downsell pra você!",
  planIds: ["up1"],
  acceptButtonText: "Quero!",
  refuseButtonText: "Não, obrigado",
  hideRefuseButton: false,
  delivery: null,
  repeatEveryHours: null,
  repeatMaxTimes: 0,
  ...over,
});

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
      name: "Downsell VIP",
      priceCents: 10000,
      duration: "monthly",
      buttonColor: "default",
      deliveryMode: "custom",
      delivery: { type: "external_link", externalUrl: "https://t.me/+down" },
      customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: "random" },
    },
  ];
  cfg.downsell = {
    enabled: true,
    defaultDelivery: null,
    generalSequences: [
      seq({ id: GEN_SEQ, delayMinutes: 10 }),
      seq({ id: "gen-disabled", enabled: false, delayMinutes: 20, message: "off" }),
    ],
    pixGeneratedSequences: [
      seq({ id: PIX_SEQ, delayMinutes: 15, message: "Voltou? Tá com desconto!" }),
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

const startEv: NormalizedEvent = {
  kind: "start",
  telegramUserId: "900",
  chatId: "900",
  firstName: "Bia",
  lastName: null,
  username: "bia",
  languageCode: "pt",
  text: null,
  startParameter: null,
  callbackData: null,
  callbackQueryId: null,
};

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

describe("funnel downsell", () => {
  it("/start agenda 1 job downsell_general pendente para a sequência habilitada", async () => {
    await handleFunnelEvent(testDb, { botId, ev: startEv });
    const jobs = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    const genJobs = jobs.filter((j) => j.kind === "downsell_general");
    expect(genJobs.length).toBe(1);
    expect(genJobs[0].status).toBe("pending");
    expect((genJobs[0].payloadJson as { sequenceId?: string }).sequenceId).toBe(GEN_SEQ);
    const delta = genJobs[0].scheduledAt.getTime() - Date.now();
    expect(delta).toBeGreaterThan(9 * 60_000);
    expect(delta).toBeLessThan(11 * 60_000);
  });

  it("ao pagar (fulfillPaidSale), jobs downsell pendentes do contato viram cancelled", async () => {
    // Cria um job downsell_general pendente para o contato.
    const { scheduleJob } = await import("./funnel-jobs.service");
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: new Date(Date.now() + 600_000),
      payload: { sequenceId: GEN_SEQ },
    });
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_pix",
      scheduledAt: new Date(Date.now() + 900_000),
      payload: { sequenceId: PIX_SEQ },
    });

    await fulfillPaidSale(testDb, cobrancaId);

    const jobs = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    const downsellJobs = jobs.filter(
      (j) => j.kind === "downsell_general" || j.kind === "downsell_pix",
    );
    expect(downsellJobs.length).toBe(2);
    expect(downsellJobs.every((j) => j.status === "cancelled")).toBe(true);
  });

  it("downsell_accept cria venda source=downsell pix_created com desconto", async () => {
    await handleFunnelEvent(testDb, { botId, ev: cb(`downsell_accept:${GEN_SEQ}`) });
    const sales = await testDb
      .select()
      .from(funnelSales)
      .where(and(eq(funnelSales.funnelId, funnelId), eq(funnelSales.source, "downsell")));
    expect(sales.length).toBe(1);
    expect(sales[0].status).toBe("pix_created");
    expect(sales[0].subtotalCents).toBe(10000);
    expect(sales[0].totalCents).toBe(5000);
    expect(sales[0].providerChargeId).toBeTruthy();
    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === "downsell.accepted")).toBe(true);
  });
});
