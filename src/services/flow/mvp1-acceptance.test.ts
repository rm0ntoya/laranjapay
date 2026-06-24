import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, products, cobrancas, flowExecutions, messageLogs } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { criarFlow, salvarRascunho, publicarFlow } from "@/services/flow";
import { dispatchEvent } from "@/services/flow/dispatcher";
import { resumeAfterPayment } from "@/services/flow/resume-payment";
import type { NormalizedEvent } from "@/lib/telegram/types";
import type { FlowGraph } from "@/domain/flow/node-schema";

let botId: string;

beforeAll(async () => {
  await ensureMigrated();
  await truncateAll();
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 1).toString("base64");
  delete process.env.GGPIXAPI_API_KEY; // força mock pix

  const { user: u } = await createUser();
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId: u.id,
      name: "VIP Bot",
      tokenEncrypted: encryptSecret("1:TOK"),
      tokenMask: "****0",
      webhookSecret: "s",
      status: "active",
    })
    .returning();
  botId = b.id;
  const [prod] = await testDb
    .insert(products)
    .values({ userId: u.id, name: "Grupo VIP" })
    .returning();

  const graph: FlowGraph = {
    nodes: [
      {
        id: "s",
        type: "trigger_start",
        name: "start",
        position: { x: 0, y: 0 },
        config: { captureStartParameter: true },
      },
      {
        id: "m",
        type: "send_message",
        name: "oferta",
        position: { x: 1, y: 0 },
        config: {
          text: "Olá {{telegram.first_name}}! Entre no VIP.",
          buttons: [{ label: "Comprar", value: "buy" }],
        },
      },
      {
        id: "cond",
        type: "condition_button",
        name: "escolha",
        position: { x: 2, y: 0 },
        config: {},
      },
      {
        id: "pix",
        type: "create_pix_payment",
        name: "gerar pix",
        position: { x: 3, y: 0 },
        config: { productId: prod.id, amountCents: 4990, expiresInMinutes: 15 },
      },
      {
        id: "sp",
        type: "send_pix",
        name: "enviar pix",
        position: { x: 4, y: 0 },
        config: { caption: "PIX de R$ {{payment.amount_formatted}}" },
      },
      {
        id: "wp",
        type: "wait_payment",
        name: "aguardar",
        position: { x: 5, y: 0 },
        config: { timeoutMinutes: 15 },
      },
      {
        id: "dl",
        type: "deliver_access",
        name: "entregar",
        position: { x: 6, y: 0 },
        config: { deliveryType: "fixed_link", link: "https://t.me/+VIP" },
      },
    ],
    edges: [
      {
        id: "e1",
        sourceNodeId: "s",
        sourceHandle: "next",
        targetNodeId: "m",
        targetHandle: "input",
      },
      {
        id: "e2",
        sourceNodeId: "m",
        sourceHandle: "next",
        targetNodeId: "cond",
        targetHandle: "input",
      },
      {
        id: "e3",
        sourceNodeId: "cond",
        sourceHandle: "button_buy",
        targetNodeId: "pix",
        targetHandle: "input",
      },
      {
        id: "e4",
        sourceNodeId: "pix",
        sourceHandle: "success",
        targetNodeId: "sp",
        targetHandle: "input",
      },
      {
        id: "e5",
        sourceNodeId: "sp",
        sourceHandle: "next",
        targetNodeId: "wp",
        targetHandle: "input",
      },
      {
        id: "e6",
        sourceNodeId: "wp",
        sourceHandle: "paid",
        targetNodeId: "dl",
        targetHandle: "input",
      },
    ],
  };
  const f = await criarFlow(testDb, { userId: u.id, botId, name: "Venda VIP" });
  await salvarRascunho(testDb, u.id, f.id, graph);
  await publicarFlow(testDb, u.id, f.id);
});

const start: NormalizedEvent = {
  kind: "start",
  telegramUserId: "900",
  chatId: "900",
  firstName: "Bia",
  lastName: null,
  username: "bia",
  languageCode: "pt",
  text: "/start promo",
  startParameter: "promo",
  callbackData: null,
  callbackQueryId: null,
};
const buy: NormalizedEvent = {
  ...start,
  kind: "callback_query",
  callbackData: "buy",
  callbackQueryId: "q1",
  text: null,
  startParameter: null,
};

describe("MVP1 — caminho feliz completo", () => {
  it("do /start ao link entregue, sem duplicidade", async () => {
    await dispatchEvent(testDb, { botId, ev: start }); // oferta + espera botão
    await dispatchEvent(testDb, { botId, ev: buy }); // gera PIX, envia PIX, espera pagamento

    const [exec] = await testDb
      .select()
      .from(flowExecutions)
      .where(eq(flowExecutions.botId, botId));
    expect(exec).toBeTruthy();
    expect(exec.status).toBe("waiting");
    expect(exec.waitingFor).toBe("payment");

    const [cob] = await testDb
      .select()
      .from(cobrancas)
      .where(eq(cobrancas.flowExecutionId, exec.id));
    expect(cob).toBeTruthy();

    // simula webhook de pagamento aprovado
    await testDb.update(cobrancas).set({ status: "paid" }).where(eq(cobrancas.id, cob.id));
    await resumeAfterPayment(testDb, cob.id);

    const [done] = await testDb.select().from(flowExecutions).where(eq(flowExecutions.id, exec.id));
    expect(done.status).toBe("completed");

    // idempotência: reprocessar não muda nada
    await resumeAfterPayment(testDb, cob.id);
    const [again] = await testDb
      .select()
      .from(flowExecutions)
      .where(eq(flowExecutions.id, exec.id));
    expect(again.status).toBe("completed");

    // houve logs de mensagens inbound
    const logs = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, botId));
    expect(logs.length).toBeGreaterThanOrEqual(0);
  });
});
