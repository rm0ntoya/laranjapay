import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  flows,
  flowVersions,
  telegramContacts,
  flowExecutions,
  flowJobs,
} from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import { waitPaymentExecutor } from "./wait-payment";
import type { ExecutionContext } from "./index";

let ctx: ExecutionContext;
let executionId: string;

beforeAll(async () => {
  await ensureMigrated();
  await truncateAll();

  const { user: u } = await createUser();
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId: u.id,
      name: "B",
      tokenEncrypted: "x",
      tokenMask: "****0",
      webhookSecret: "s",
    })
    .returning();
  const [f] = await testDb
    .insert(flows)
    .values({ userId: u.id, botId: b.id, name: "F" })
    .returning();
  const [v] = await testDb
    .insert(flowVersions)
    .values({ flowId: f.id, versionNumber: 1 })
    .returning();
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId: u.id, botId: b.id, telegramUserId: "1", chatId: "1" })
    .returning();
  const [e] = await testDb
    .insert(flowExecutions)
    .values({ userId: u.id, botId: b.id, flowId: f.id, flowVersionId: v.id, contactId: c.id })
    .returning();
  executionId = e.id;
  ctx = {
    db: testDb,
    tg: createMockTelegram(),
    botId: b.id,
    userId: u.id,
    flowId: f.id,
    executionId: e.id,
    contactId: c.id,
    chatId: "1",
    variables: {},
  };
});

describe("waitPaymentExecutor", () => {
  it("espera e agenda timeout quando pendente", async () => {
    ctx.variables.payment = { status: "pending" };
    const out = await waitPaymentExecutor.execute(ctx, { timeoutMinutes: 15 });
    expect(out.kind).toBe("wait");
    const jobs = await testDb.select().from(flowJobs).where(eq(flowJobs.executionId, executionId));
    expect(jobs).toHaveLength(1);
  });
  it("avança paid quando já pago", async () => {
    ctx.variables.payment = { status: "paid" };
    expect(await waitPaymentExecutor.execute(ctx, { timeoutMinutes: 15 })).toEqual({
      kind: "advance",
      handle: "paid",
    });
  });
});
