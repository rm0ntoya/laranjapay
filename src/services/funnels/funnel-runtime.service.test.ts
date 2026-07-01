// src/services/funnels/funnel-runtime.service.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  funnelBots,
  funnelSales,
  funnelEvents,
  telegramContacts,
  funnelSubscriptions,
} from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import * as telegramClient from "@/lib/telegram/client";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { criarFunnel } from "./funnel.service";
import { atualizarConfig } from "./funnel-config.service";
import { handleFunnelEvent } from "./funnel-runtime.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import type { NormalizedEvent } from "@/lib/telegram/types";

let userId: string;
let funnelId: string;
let botId: string;
let planId: string;
beforeAll(async () => {
  await ensureMigrated();
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 7).toString("base64");
  delete process.env.GGPIXAPI_API_KEY;
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  const f = await criarFunnel(testDb, { userId, name: "F" });
  funnelId = f.id;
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
  const cfg = defaultFunnelConfig();
  planId = "plan1";
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [
    {
      id: planId,
      name: "VIP",
      priceCents: 4990,
      duration: "monthly",
      buttonColor: "default",
      deliveryMode: "default",
      delivery: { type: "message", message: "Bem-vindo VIP" },
      customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: "random" },
    },
  ];
  await atualizarConfig(testDb, userId, funnelId, cfg);
  const { atualizarStatus } = await import("./funnel.service");
  await atualizarStatus(testDb, userId, funnelId, "active");
});

const start: NormalizedEvent = {
  kind: "start",
  telegramUserId: "900",
  chatId: "900",
  firstName: "Bia",
  lastName: null,
  username: "bia",
  languageCode: "pt",
  text: "/start",
  startParameter: null,
  callbackData: null,
  callbackQueryId: null,
};
const cb = (data: string): NormalizedEvent => ({
  ...start,
  kind: "callback_query",
  callbackData: data,
  callbackQueryId: "q1",
  text: null,
});

// Roda handleFunnelEvent com um mock Telegram compartilhado para inspecionar `sent`.
async function handleFunnelEventCapturing(
  ev: NormalizedEvent,
): Promise<ReturnType<typeof createMockTelegram>> {
  const tg = createMockTelegram();
  const spy = vi.spyOn(telegramClient, "telegramFor").mockReturnValue(tg);
  try {
    await handleFunnelEvent(testDb, { botId, ev });
  } finally {
    spy.mockRestore();
  }
  return tg;
}

describe("funnel-runtime", () => {
  it("/start envia boas-vindas e registra evento", async () => {
    await handleFunnelEvent(testDb, { botId, ev: start });
    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === "telegram.start")).toBe(true);
    expect(evs.some((e) => e.type === "welcome.sent")).toBe(true);
  });
  it("plan:<id> cria venda pix_created com cobrança", async () => {
    await handleFunnelEvent(testDb, { botId, ev: start });
    await handleFunnelEvent(testDb, { botId, ev: cb("show_plans") });
    await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
    const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
    expect(sales.length).toBe(1);
    expect(sales[0].status).toBe("pix_created");
    expect(sales[0].providerChargeId).toBeTruthy();
  });

  describe("packs", () => {
    const packId = "pack1";
    const enablePacks = async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [
        {
          id: planId,
          name: "VIP",
          priceCents: 4990,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: { type: "message", message: "Bem-vindo VIP" },
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      cfg.packs = {
        enabled: true,
        items: [
          {
            id: packId,
            enabled: true,
            name: "Pack Fotos",
            priceCents: 2990,
            description: "Coleção",
            media: [],
            delivery: { type: "message", message: "Aqui está seu pack" },
            buttonText: "Comprar",
          },
          {
            id: "packOff",
            enabled: false,
            name: "Off",
            priceCents: 1000,
            description: "",
            media: [],
            delivery: { type: "message", message: "x" },
            buttonText: "Comprar",
          },
        ],
      };
      await atualizarConfig(testDb, userId, funnelId, cfg);
    };

    it("show_packs envia botões dos packs habilitados e registra packs.shown", async () => {
      await enablePacks();
      await handleFunnelEvent(testDb, { botId, ev: cb("show_packs") });
      const evs = await testDb
        .select()
        .from(funnelEvents)
        .where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === "packs.shown")).toBe(true);
    });

    it("pack:<id> cria venda source=pack pix_created", async () => {
      await enablePacks();
      await handleFunnelEvent(testDb, { botId, ev: cb(`pack:${packId}`) });
      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(1);
      expect(sales[0].source).toBe("pack");
      expect(sales[0].packId).toBe(packId);
      expect(sales[0].status).toBe("pix_created");
      expect(sales[0].providerChargeId).toBeTruthy();
      expect(sales[0].totalCents).toBe(2990);
    });

    it("pack:<id> de pack desabilitado não cria venda", async () => {
      await enablePacks();
      await handleFunnelEvent(testDb, { botId, ev: cb("pack:packOff") });
      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(0);
    });
  });

  describe("ranking (top assinantes)", () => {
    const enableRanking = async (contactId: string) => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.ranking = {
        enabled: true,
        title: "Top",
        criteria: "amount_spent",
        period: "all_time",
        limit: 5,
        messageTemplate: "Ranking:\n{ranking}",
      };
      await atualizarConfig(testDb, userId, funnelId, cfg);
      // seed venda paga p/ o contato
      await testDb.insert(funnelSales).values({
        userId,
        funnelId,
        botId,
        contactId,
        status: "paid",
        source: "main_plan",
        totalCents: 19900,
        subtotalCents: 19900,
        paidAt: new Date(),
      } as never);
    };

    it("show_ranking envia mensagem com ranking formatado e registra ranking.viewed", async () => {
      // cria o contato via /start (Bia, chatId 900)
      await handleFunnelEvent(testDb, { botId, ev: start });
      const [contact] = await testDb
        .select()
        .from(telegramContacts)
        .where(eq(telegramContacts.botId, botId));
      await enableRanking(contact.id);
      const tg = await handleFunnelEventCapturing(cb("show_ranking"));
      const msg = tg.sent.find((m) => m.text.includes("Ranking:"));
      expect(msg).toBeTruthy();
      expect(msg!.text).toContain("1. Bia — R$ 199,00");
      const evs = await testDb
        .select()
        .from(funnelEvents)
        .where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === "ranking.viewed")).toBe(true);
    });

    it("show_ranking não envia quando ranking desabilitado", async () => {
      await handleFunnelEvent(testDb, { botId, ev: start });
      const tg = await handleFunnelEventCapturing(cb("show_ranking"));
      expect(tg.sent.some((m) => m.text?.includes("Ranking"))).toBe(false);
    });
  });

  describe("order bump", () => {
    const enableCustomBump = async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [
        {
          id: planId,
          name: "VIP",
          priceCents: 4990,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: { type: "message", message: "Bem-vindo VIP" },
          customOrderBump: {
            enabled: true,
            name: "eBook Bônus",
            priceCents: 1000,
            description: "Material extra",
            ctaMessage: "Quer adicionar?",
            acceptButtonText: "Sim",
            refuseButtonText: "Não",
            media: [],
            delivery: null,
          },
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      await atualizarConfig(testDb, userId, funnelId, cfg);
    };

    it("plan:<id> com bump custom envia oferta e NÃO cria venda", async () => {
      await enableCustomBump();
      await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(0);
      const evs = await testDb
        .select()
        .from(funnelEvents)
        .where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === "order_bump.shown")).toBe(true);
    });

    it("bump_yes cria venda com 2 itens (plano + bump)", async () => {
      await enableCustomBump();
      await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
      await handleFunnelEvent(testDb, { botId, ev: cb(`bump_yes:${planId}`) });
      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(1);
      expect(sales[0].itemsJson.length).toBe(2);
      expect(sales[0].totalCents).toBe(4990 + 1000);
      const evs = await testDb
        .select()
        .from(funnelEvents)
        .where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === "order_bump.accepted")).toBe(true);
    });

    it("bump_no cria venda só com plano (1 item)", async () => {
      await enableCustomBump();
      await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
      await handleFunnelEvent(testDb, { botId, ev: cb(`bump_no:${planId}`) });
      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(1);
      expect(sales[0].itemsJson.length).toBe(1);
      expect(sales[0].totalCents).toBe(4990);
      const evs = await testDb
        .select()
        .from(funnelEvents)
        .where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === "order_bump.refused")).toBe(true);
    });
  });

  describe("check: escopo de tenant", () => {
    it("check de venda de OUTRO contato não retorna 'confirmado' (escopo por contactId)", async () => {
      // contato atacante: o do `start` (telegramUserId 900). Cria-o primeiro.
      await handleFunnelEvent(testDb, { botId, ev: start });

      // vítima: outro contato, com uma venda paga.
      const [victim] = await testDb
        .insert(telegramContacts)
        .values({ userId, botId, telegramUserId: "999", chatId: "999" })
        .returning();
      const [sale] = await testDb
        .insert(funnelSales)
        .values({
          userId,
          funnelId,
          botId,
          contactId: victim.id,
          source: "main_plan",
          planId,
          status: "paid",
          itemsJson: [{ id: planId, type: "plan", name: "VIP", priceCents: 4990, quantity: 1 }],
          subtotalCents: 4990,
          totalCents: 4990,
        })
        .returning();

      // atacante sonda o UUID da venda da vítima
      const tg = await handleFunnelEventCapturing(cb(`check:${sale.id}`));
      const last = tg.sent[tg.sent.length - 1];
      expect(last.text).toContain("Ainda não identificamos o pagamento");
      expect(last.text).not.toContain("confirmado");
    });

    it("check da própria venda paga retorna confirmado", async () => {
      await handleFunnelEvent(testDb, { botId, ev: start });
      const [own] = await testDb
        .select()
        .from(telegramContacts)
        .where(eq(telegramContacts.telegramUserId, "900"));
      const [sale] = await testDb
        .insert(funnelSales)
        .values({
          userId,
          funnelId,
          botId,
          contactId: own.id,
          source: "main_plan",
          planId,
          status: "paid",
          itemsJson: [{ id: planId, type: "plan", name: "VIP", priceCents: 4990, quantity: 1 }],
          subtotalCents: 4990,
          totalCents: 4990,
        })
        .returning();

      const tg = await handleFunnelEventCapturing(cb(`check:${sale.id}`));
      const last = tg.sent[tg.sent.length - 1];
      expect(last.text).toContain("confirmado");
    });
  });

  describe("renovação de assinatura", () => {
    it("renew:<id> gera venda de renovacao com desconto quando habilitado", async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [
        {
          id: planId,
          name: "VIP",
          priceCents: 10000,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: null,
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      cfg.subscription.renewalDiscountEnabled = true;
      cfg.subscription.renewalDiscountPercentage = 10;
      await atualizarConfig(testDb, userId, funnelId, cfg);
      const { atualizarStatus } = await import("./funnel.service");
      await atualizarStatus(testDb, userId, funnelId, "active");

      // cria o contato via /start (Bia, chatId 900)
      await handleFunnelEvent(testDb, { botId, ev: start });
      const [contact] = await testDb
        .select()
        .from(telegramContacts)
        .where(eq(telegramContacts.botId, botId));

      const [sub] = await testDb
        .insert(funnelSubscriptions)
        .values({
          userId,
          funnelId,
          contactId: contact.id,
          planId,
          currentPeriodEnd: new Date(Date.now() + 86400000),
        })
        .returning();

      await handleFunnelEvent(testDb, { botId, ev: cb(`renew:${sub.id}`) });

      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      const renewalSale = sales.find((s) => s.source === "renewal");
      expect(renewalSale?.status).toBe("pix_created");
      expect(renewalSale?.totalCents).toBe(9000); // 10000 - 10%
    });

    it("renew:<id> sem desconto habilitado cobra preço cheio", async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [
        {
          id: planId,
          name: "VIP",
          priceCents: 10000,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: null,
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      cfg.subscription.renewalDiscountEnabled = false;
      cfg.subscription.renewalDiscountPercentage = 10;
      await atualizarConfig(testDb, userId, funnelId, cfg);
      const { atualizarStatus } = await import("./funnel.service");
      await atualizarStatus(testDb, userId, funnelId, "active");

      await handleFunnelEvent(testDb, { botId, ev: start });
      const [contact] = await testDb
        .select()
        .from(telegramContacts)
        .where(eq(telegramContacts.botId, botId));

      const [sub] = await testDb
        .insert(funnelSubscriptions)
        .values({
          userId,
          funnelId,
          contactId: contact.id,
          planId,
          currentPeriodEnd: new Date(Date.now() + 86400000),
        })
        .returning();

      await handleFunnelEvent(testDb, { botId, ev: cb(`renew:${sub.id}`) });

      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      const renewalSale = sales.find((s) => s.source === "renewal");
      expect(renewalSale?.totalCents).toBe(10000);
    });
  });

  describe("upsell/downsell resolvem upsellPlans", () => {
    it("upsell com planId em upsellPlans resolve e gera PIX corretamente", async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [
        {
          id: planId,
          name: "VIP",
          priceCents: 4990,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: { type: "message", message: "ok" },
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      cfg.upsellPlans = [
        {
          id: "up1",
          name: "Upgrade VIP+",
          priceCents: 9990,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: { type: "message", message: "upgrade ok" },
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      cfg.upsell = {
        enabled: true,
        defaultDelivery: null,
        sequences: [
          {
            id: "seq1",
            enabled: true,
            media: [],
            delayMinutes: 0,
            discountType: "percentage",
            discountValue: 0,
            message: "Upgrade?",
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
      const { atualizarStatus } = await import("./funnel.service");
      await atualizarStatus(testDb, userId, funnelId, "active");

      await handleFunnelEvent(testDb, { botId, ev: cb("upsell_accept:seq1") });
      const sales = await testDb
        .select()
        .from(funnelSales)
        .where(eq(funnelSales.funnelId, funnelId));
      const upsellSale = sales.find((s) => s.source === "upsell");
      expect(upsellSale?.status).toBe("pix_created");
      expect(upsellSale?.totalCents).toBe(9990);
    });

    it("show_plans nunca lista planos de upsellPlans", async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [
        {
          id: planId,
          name: "Visível",
          priceCents: 4990,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: null,
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      cfg.upsellPlans = [
        {
          id: "hidden1",
          name: "Oculto",
          priceCents: 9990,
          duration: "monthly",
          buttonColor: "default",
          deliveryMode: "default",
          delivery: null,
          customOrderBump: null,
          priceVariation: { enabled: false, amountCents: 0, direction: "random" },
        },
      ];
      await atualizarConfig(testDb, userId, funnelId, cfg);
      const { atualizarStatus } = await import("./funnel.service");
      await atualizarStatus(testDb, userId, funnelId, "active");

      const tg = await handleFunnelEventCapturing(cb("show_plans"));
      const lastMsg = tg.sent[tg.sent.length - 1];
      expect(lastMsg.buttons?.some((b) => b.value === "plan:hidden1")).toBe(false);
      expect(lastMsg.buttons?.some((b) => b.value === `plan:${planId}`)).toBe(true);
    });
  });
});
