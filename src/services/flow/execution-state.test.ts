import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, flows, flowVersions } from "@/db/schema";
import {
  upsertContact,
  startExecution,
  findWaitingExecution,
  persistExecution,
} from "./execution-state";
import type { NormalizedEvent } from "@/lib/telegram/types";

let userId: string;
let botId: string;
let flowId: string;
let versionId: string;
const ev: NormalizedEvent = {
  kind: "start",
  telegramUserId: "777",
  chatId: "777",
  firstName: "Zé",
  lastName: null,
  username: "ze",
  languageCode: "pt",
  text: "/start promo",
  startParameter: "promo",
  callbackData: null,
  callbackQueryId: null,
};

beforeAll(async () => {
  await ensureMigrated();
});

beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId,
      name: "B",
      tokenEncrypted: "x",
      tokenMask: "****0",
      webhookSecret: "s",
    })
    .returning();
  botId = b.id;
  const [f] = await testDb.insert(flows).values({ userId, botId, name: "F" }).returning();
  flowId = f.id;
  const [v] = await testDb
    .insert(flowVersions)
    .values({ flowId, versionNumber: 1, status: "published" })
    .returning();
  versionId = v.id;
});

describe("execution-state", () => {
  it("upsert de contato captura origin e é idempotente", async () => {
    const c1 = await upsertContact(testDb, { userId, botId, ev });
    expect(c1.origin).toBe("promo");
    const c2 = await upsertContact(testDb, { userId, botId, ev });
    expect(c2.id).toBe(c1.id);
  });
  it("cria execução e a encontra esperando", async () => {
    const c = await upsertContact(testDb, { userId, botId, ev });
    const exec = await startExecution(testDb, {
      userId,
      botId,
      flowId,
      flowVersionId: versionId,
      contactId: c.id,
      variables: {},
    });
    await persistExecution(testDb, exec.id, {
      status: "waiting",
      waitingFor: "button",
      currentNodeId: "cond1",
    });
    const found = await findWaitingExecution(testDb, c.id, "button");
    expect(found?.id).toBe(exec.id);
    expect(found?.currentNodeId).toBe("cond1");
  });
});
