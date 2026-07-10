// src/services/funnels/funnel-sales.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, telegramContacts, funnelSales } from "@/db/schema";
import { criarFunnel } from "./funnel.service";
import { criarCarrinho, gerarPix, marcarPago } from "./funnel-sales.service";

let userId: string;
let funnelId: string;
let botId: string;
let contactId: string;
beforeAll(async () => {
  await ensureMigrated();
  delete process.env.GGPIXAPI_API_KEY;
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
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "1", chatId: "1" })
    .returning();
  contactId = c.id;
});

describe("funnel-sales.service", () => {
  it("cria carrinho com total correto e gera PIX idempotente no pagamento", async () => {
    const { getPix } = await import("@/lib/payments/instance");
    const pix = await getPix();
    const sale = await criarCarrinho(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      source: "main_plan",
      planId: "p1",
      items: [{ id: "i", type: "plan", name: "VIP", priceCents: 4990, quantity: 1 }],
    });
    expect(sale.totalCents).toBe(4990);
    const withPix = await gerarPix(testDb, pix, sale.id);
    expect(withPix.status).toBe("pix_created");
    expect(withPix.providerChargeId).toBeTruthy();
    expect(typeof withPix.pixCopyPaste).toBe("string");

    const r1 = await marcarPago(testDb, withPix.providerChargeId!);
    expect(r1?.sale.status).toBe("paid");
    const r2 = await marcarPago(testDb, withPix.providerChargeId!); // idempotente
    expect(r2?.sale.status).toBe("paid");
    const [row] = await testDb.select().from(funnelSales).where(eq(funnelSales.id, sale.id));
    expect(row.status).toBe("paid");
  });
});
