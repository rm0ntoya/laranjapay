import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, flowExecutions } from "@/db/schema";
import { criarFlow, salvarRascunho, publicarFlow } from "@/services/flow";
import { encryptSecret, maskToken } from "@/lib/crypto/secret-box";
import { dispatchEvent } from "./dispatcher";
import type { NormalizedEvent } from "@/lib/telegram/types";
import type { FlowGraph } from "@/domain/flow/node-schema";

let botId: string;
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
      name: "m",
      position: { x: 1, y: 0 },
      config: {
        text: "Olá {{telegram.first_name}}",
        buttons: [{ label: "Comprar", value: "buy" }],
      },
    },
    { id: "cond", type: "condition_button", name: "cond", position: { x: 2, y: 0 }, config: {} },
    {
      id: "done",
      type: "send_message",
      name: "done",
      position: { x: 3, y: 0 },
      config: { text: "feito" },
    },
  ],
  edges: [
    { id: "e1", sourceNodeId: "s", sourceHandle: "next", targetNodeId: "m", targetHandle: "input" },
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
      targetNodeId: "done",
      targetHandle: "input",
    },
  ],
};

beforeAll(async () => {
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 5).toString("base64");
  await ensureMigrated();
  await truncateAll();
  const { user } = await createUser();
  const token = "fake-bot-token:abc";
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId: user.id,
      name: "B",
      tokenEncrypted: encryptSecret(token),
      tokenMask: maskToken(token),
      webhookSecret: "s",
    })
    .returning();
  botId = b.id;
  const f = await criarFlow(testDb, { userId: user.id, botId, name: "F" });
  await salvarRascunho(testDb, user.id, f.id, graph);
  await publicarFlow(testDb, user.id, f.id);
});

const startEv: NormalizedEvent = {
  kind: "start",
  telegramUserId: "321",
  chatId: "321",
  firstName: "Lia",
  lastName: null,
  username: null,
  languageCode: "pt",
  text: "/start promo",
  startParameter: "promo",
  callbackData: null,
  callbackQueryId: null,
};

describe("dispatchEvent", () => {
  it("/start cria execução esperando no condition_button", async () => {
    await dispatchEvent(testDb, { botId, ev: startEv });
    const execs = await testDb.select().from(flowExecutions).where(eq(flowExecutions.botId, botId));
    expect(execs.some((e) => e.status === "waiting" && e.currentNodeId === "cond")).toBe(true);
  });
  it('callback "buy" retoma e completa', async () => {
    await dispatchEvent(testDb, {
      botId,
      ev: {
        ...startEv,
        kind: "callback_query",
        callbackData: "buy",
        callbackQueryId: "q1",
        text: null,
        startParameter: null,
      },
    });
    const execs = await testDb.select().from(flowExecutions).where(eq(flowExecutions.botId, botId));
    expect(execs.some((e) => e.status === "completed")).toBe(true);
  });
});
