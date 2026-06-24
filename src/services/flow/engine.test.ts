import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createMockTelegram } from "@/lib/telegram/mock";
import { walkFrom } from "./engine";
import type { ExecutionContext } from "./executors";
import type { FlowGraph } from "@/domain/flow/node-schema";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, telegramContacts, flows, flowVersions, flowExecutions } from "@/db/schema";
import "@/services/flow/executors/trigger-start";
import "@/services/flow/executors/send-message";
import "@/services/flow/executors/condition-button";

function makeCtx(tg = createMockTelegram()): ExecutionContext {
  return {
    db: {} as never,
    tg,
    botId: "b",
    userId: "u",
    flowId: "f",
    executionId: "e",
    contactId: "c",
    chatId: "1",
    variables: {},
  };
}
const graph: FlowGraph = {
  nodes: [
    { id: "s", type: "trigger_start", name: "start", position: { x: 0, y: 0 }, config: {} },
    {
      id: "m",
      type: "send_message",
      name: "m",
      position: { x: 1, y: 0 },
      config: { text: "oi", buttons: [{ label: "Comprar", value: "buy" }] },
    },
    { id: "cond", type: "condition_button", name: "cond", position: { x: 2, y: 0 }, config: {} },
    {
      id: "m2",
      type: "send_message",
      name: "m2",
      position: { x: 3, y: 0 },
      config: { text: "comprou!" },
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
      targetNodeId: "m2",
      targetHandle: "input",
    },
  ],
};

describe("walkFrom", () => {
  it("envia msg e para esperando no condition_button", async () => {
    const tg = createMockTelegram();
    const patches: unknown[] = [];
    await walkFrom(makeCtx(tg), graph, "s", {
      persist: async (_id, p) => {
        patches.push(p);
      },
      log: async () => {},
    });
    expect(tg.sent[0].text).toBe("oi");
    expect(patches.at(-1)).toMatchObject({
      status: "waiting",
      waitingFor: "button",
      currentNodeId: "cond",
    });
  });
  it("retomando no condition_button com callback avança e completa", async () => {
    const tg = createMockTelegram();
    const patches: { status?: string }[] = [];
    const ctx = makeCtx(tg);
    ctx.inbound = { kind: "callback_query", callbackData: "buy", text: null };
    await walkFrom(ctx, graph, "cond", {
      persist: async (_id, p) => {
        patches.push(p as { status?: string });
      },
      log: async () => {},
    });
    expect(tg.sent[0].text).toBe("comprou!");
    expect(patches.at(-1)?.status).toBe("completed");
  });
});

describe("walkFrom com defaultHooks (DB real)", () => {
  beforeAll(async () => {
    await ensureMigrated();
  });

  beforeEach(async () => {
    await truncateAll();
  });

  it("sem hooks explícitos, persiste status completed via defaultHooks ligado ao db real", async () => {
    const { user } = await createUser();
    const [bot] = await testDb
      .insert(telegramBots)
      .values({
        userId: user.id,
        name: "B",
        tokenEncrypted: "x",
        tokenMask: "****0",
        webhookSecret: "s",
      })
      .returning();
    const [flow] = await testDb
      .insert(flows)
      .values({ userId: user.id, botId: bot.id, name: "F" })
      .returning();
    const [version] = await testDb
      .insert(flowVersions)
      .values({ flowId: flow.id, versionNumber: 1, status: "published" })
      .returning();
    const [contact] = await testDb
      .insert(telegramContacts)
      .values({
        userId: user.id,
        botId: bot.id,
        telegramUserId: "999",
        chatId: "999",
      })
      .returning();
    const [exec] = await testDb
      .insert(flowExecutions)
      .values({
        userId: user.id,
        botId: bot.id,
        flowId: flow.id,
        flowVersionId: version.id,
        contactId: contact.id,
        status: "running",
      })
      .returning();

    const oneNodeGraph: FlowGraph = {
      nodes: [
        { id: "s", type: "trigger_start", name: "start", position: { x: 0, y: 0 }, config: {} },
      ],
      edges: [],
    };
    const ctx: ExecutionContext = {
      db: testDb as never,
      tg: createMockTelegram(),
      botId: bot.id,
      userId: user.id,
      flowId: flow.id,
      executionId: exec.id,
      contactId: contact.id,
      chatId: "999",
      variables: {},
    };

    await walkFrom(ctx, oneNodeGraph, "s");

    const [row] = await testDb.select().from(flowExecutions).where(eq(flowExecutions.id, exec.id));
    expect(row.status).toBe("completed");
    expect(row.currentNodeId).toBe("s");
  });
});
