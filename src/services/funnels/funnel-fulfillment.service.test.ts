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
import { criarFunnel } from "./funnel.service";
import { atualizarConfig } from "./funnel-config.service";
import { atualizarStatus } from "./funnel.service";
import { fulfillPaidSale } from "./funnel-fulfillment.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";

const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({ telegramFor: () => sharedMock }));

let userId: string;
let funnelId: string;
let botId: string;
let contactId: string;
let cobrancaId: string;

beforeAll(async () => {
  await ensureMigrated();
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString("base64");
  process.env.TELEGRAM_FAKE = "1";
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
    .values({ userId, botId, telegramUserId: "1", chatId: "1" })
    .returning();
  contactId = c.id;
  const cfg = defaultFunnelConfig();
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
  ];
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

describe("fulfillPaidSale", () => {
  it("entrega uma vez e é idempotente", async () => {
    await fulfillPaidSale(testDb, cobrancaId);
    const [s1] = await testDb
      .select()
      .from(funnelSales)
      .where(eq(funnelSales.providerChargeId, cobrancaId));
    expect(s1.status).toBe("paid");
    await fulfillPaidSale(testDb, cobrancaId); // 2ª vez não reentrega
    expect(sharedMock.sent.filter((m) => m.text.includes("t.me/+vip")).length).toBe(1);
  });

  it("venda de pack entrega via delivery do pack", async () => {
    const cfg = defaultFunnelConfig();
    cfg.packs = {
      enabled: true,
      items: [
        {
          id: "pk1",
          enabled: true,
          name: "Pack Fotos",
          priceCents: 2990,
          description: "",
          media: [],
          delivery: { type: "message", message: "Seu pack entregue" },
          buttonText: "Comprar",
        },
      ],
    };
    await atualizarConfig(testDb, userId, funnelId, cfg);
    const [cob] = await testDb
      .insert(cobrancas)
      .values({
        userId,
        valorBaseCents: 2990,
        taxaCents: 0,
        liquidoCents: 2990,
        status: "paid",
        expiresAt: new Date(Date.now() + 60000),
      })
      .returning();
    await testDb.insert(funnelSales).values({
      userId,
      funnelId,
      botId,
      contactId,
      source: "pack",
      packId: "pk1",
      status: "pix_created",
      providerChargeId: cob.id,
      itemsJson: [{ id: "pk1", type: "pack", name: "Pack Fotos", priceCents: 2990, quantity: 1 }],
      subtotalCents: 2990,
      totalCents: 2990,
    });
    await fulfillPaidSale(testDb, cob.id);
    expect(sharedMock.sent.filter((m) => m.text.includes("Seu pack entregue")).length).toBe(1);
  });

  it("entrega falhando após o claim loga delivery.failed e propaga o erro", async () => {
    const spy = vi.spyOn(sharedMock, "sendMessage").mockRejectedValue(new Error("telegram down"));
    await expect(fulfillPaidSale(testDb, cobrancaId)).rejects.toThrow("telegram down");

    const events = await testDb
      .select()
      .from(funnelEvents)
      .where(eq(funnelEvents.type, "delivery.failed"));
    expect(events).toHaveLength(1);
    expect((events[0].payloadJson as { error?: string }).error).toContain("telegram down");

    // venda permanece 'paid' (claim irreversível) — falha agora é observável, não silenciosa.
    const [sale] = await testDb
      .select()
      .from(funnelSales)
      .where(eq(funnelSales.providerChargeId, cobrancaId));
    expect(sale.status).toBe("paid");
    spy.mockRestore();
  });
});
