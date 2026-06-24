// src/services/funnels/mvp-acceptance.test.ts
//
// Teste de ACEITAÇÃO E2E do MVP — prova o caminho vendável completo do funil
// mapeando cada critério da spec §29 a uma asserção rastreável.
//
// Usa apenas serviços reais já construídos nesta branch (todos verdes):
// criar funil → vincular bot → config boas-vindas + plano → ativar →
// /start (boas-vindas) → escolher plano (PIX) → webhook pago (entrega) → métricas.
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  telegramContacts,
  funnelBots,
  funnelSales,
  funnelEvents,
  cobrancas,
} from "@/db/schema";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { createMockTelegram } from "@/lib/telegram/mock";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import type { NormalizedEvent } from "@/lib/telegram/types";
import { criarFunnel, atualizarStatus } from "./funnel.service";
import { vincularBot, atualizarConfig, listarBotsDoFunnel } from "./funnel-config.service";
import { handleFunnelEvent } from "./funnel-runtime.service";
import { fulfillPaidSale } from "./funnel-fulfillment.service";
import { funnelMetrics } from "./funnel-analytics.service";

// Mock telegram compartilhado: tanto o runtime quanto o fulfillment resolvem
// `telegramFor` deste módulo, então tudo que o bot "enviaria" cai em sharedMock.sent.
const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({ telegramFor: () => sharedMock }));

const WELCOME = "Olá! Bem-vindo ao VIP. 👋";
const PLAN_ID = "planVip";
const PRICE_CENTS = 4990;
const DELIVERY_LINK = "https://t.me/+vip";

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

beforeAll(async () => {
  await ensureMigrated();
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 9).toString("base64");
  // provider PIX determinístico (mock): sem API key real
  delete process.env.GGPIXAPI_API_KEY;
});

beforeEach(async () => {
  await truncateAll();
  sharedMock.sent.length = 0;
});

describe("MVP aceitação E2E (spec §29)", () => {
  it("percorre a jornada vendável completa e cobre os 12 critérios", async () => {
    const testStart = new Date(Date.now() - 60_000); // referência bem antes do /start
    const { user } = await createUser();
    const userId = user.id;

    // §29: usuário consegue criar um funil
    const funnel = await criarFunnel(testDb, { userId, name: "Funil VIP" });
    const funnelId = funnel.id;
    expect(funnel.status).toBe("draft");

    // §29: usuário consegue vincular um bot
    // token real criptografado — o runtime/fulfillment descriptografa em tempo de execução.
    const [bot] = await testDb
      .insert(telegramBots)
      .values({
        userId,
        name: "BotVIP",
        tokenEncrypted: encryptSecret("1:TOK"),
        tokenMask: "****0",
        webhookSecret: "s",
        status: "active",
      })
      .returning();
    const botId = bot.id;
    await vincularBot(testDb, userId, funnelId, botId);
    expect(await listarBotsDoFunnel(testDb, userId, funnelId)).toContain(botId);

    // §29: usuário consegue configurar mensagem de boas-vindas
    // §29: usuário consegue cadastrar planos
    const cfg = defaultFunnelConfig();
    cfg.bots.linkedBotIds = [botId];
    cfg.welcome.message = WELCOME;
    cfg.plans = [
      {
        id: PLAN_ID,
        name: "VIP",
        priceCents: PRICE_CENTS,
        duration: "monthly",
        buttonColor: "default",
        deliveryMode: "custom",
        delivery: { type: "external_link", externalUrl: DELIVERY_LINK },
        customOrderBump: null,
        priceVariation: { enabled: false, amountCents: 0, direction: "random" },
      },
    ];
    const saved = await atualizarConfig(testDb, userId, funnelId, cfg);
    // round-trip: boas-vindas e plano persistem corretamente
    expect(saved.configJson.welcome.message).toBe(WELCOME);
    expect(saved.configJson.plans).toHaveLength(1);
    expect(saved.configJson.plans[0].priceCents).toBe(PRICE_CENTS);
    expect(saved.configJson.plans[0].delivery?.externalUrl).toBe(DELIVERY_LINK);

    // ativar o funil — requisito p/ o runtime processá-lo
    expect((await atualizarStatus(testDb, userId, funnelId, "active")).status).toBe("active");

    // §29: cliente consegue dar /start no bot
    await handleFunnelEvent(testDb, { botId, ev: start });

    // contato criado/upsertado em telegram_contacts
    const [contact] = await testDb
      .select()
      .from(telegramContacts)
      .where(eq(telegramContacts.botId, botId));
    expect(contact).toBeTruthy();
    expect(contact.telegramUserId).toBe("900");

    // §29: bot envia boas-vindas — evento telegram.start logado + msg com texto de boas-vindas
    const evs1 = await testDb
      .select()
      .from(funnelEvents)
      .where(eq(funnelEvents.funnelId, funnelId));
    expect(evs1.some((e) => e.type === "telegram.start")).toBe(true);
    expect(sharedMock.sent.some((m) => m.text.includes("Bem-vindo ao VIP"))).toBe(true);

    // §29: cliente consegue escolher plano
    await handleFunnelEvent(testDb, { botId, ev: cb("show_plans") });
    await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${PLAN_ID}`) });

    // §29: sistema gera PIX — venda pix_created com providerChargeId (cobrança)
    const [sale] = await testDb
      .select()
      .from(funnelSales)
      .where(eq(funnelSales.funnelId, funnelId));
    expect(sale).toBeTruthy();
    expect(sale.status).toBe("pix_created");
    expect(sale.providerChargeId).toBeTruthy();
    const providerChargeId = sale.providerChargeId!;

    // §29: bot envia QR Code / copia-e-cola — msg com o código PIX copia-e-cola
    expect(sale.pixCopyPaste).toBeTruthy();
    expect(sharedMock.sent.some((m) => m.text.includes(sale.pixCopyPaste!))).toBe(true);

    // §29: webhook confirma pagamento
    // simula a fiação de produção: marca a cobrança subjacente como paga e chama
    // fulfillPaidSale (que faz o claim CAS por conta própria — NÃO chamar marcarPago à parte).
    await testDb
      .update(cobrancas)
      .set({ status: "paid" })
      .where(eq(cobrancas.id, providerChargeId));
    await fulfillPaidSale(testDb, providerChargeId);

    const [paidSale] = await testDb
      .select()
      .from(funnelSales)
      .where(eq(funnelSales.providerChargeId, providerChargeId));
    expect(paidSale.status).toBe("paid");

    // §29: sistema entrega acesso automaticamente — msg com o link de entrega do plano
    expect(sharedMock.sent.some((m) => m.text.includes("t.me/+vip"))).toBe(true);

    // §29: painel mostra leads, PIX gerados, PIX pagos e receita
    const m = await funnelMetrics(testDb, {
      userId,
      funnelId,
      from: testStart,
      to: new Date(Date.now() + 60_000),
    });
    expect(m.leads).toBeGreaterThanOrEqual(1);
    expect(m.pixCreated).toBeGreaterThanOrEqual(1);
    expect(m.pixPaid).toBeGreaterThanOrEqual(1);
    expect(m.revenueCents).toBe(PRICE_CENTS);

    // BONUS: idempotência no caminho E2E completo — 2ª chamada não reentrega.
    const deliveriesBefore = sharedMock.sent.filter((msg) => msg.text.includes("t.me/+vip")).length;
    await fulfillPaidSale(testDb, providerChargeId);
    const deliveriesAfter = sharedMock.sent.filter((msg) => msg.text.includes("t.me/+vip")).length;
    expect(deliveriesBefore).toBe(1);
    expect(deliveriesAfter).toBe(1);
  });
});
