import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  products,
  flows,
  flowVersions,
  flowExecutions,
  telegramContacts,
  cobrancas,
} from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import { createPixExecutor } from "./create-pix";
import type { ExecutionContext } from "./index";

let ctx: ExecutionContext;
let productId: string;
let executionId: string;

beforeAll(async () => {
  await ensureMigrated();
  await truncateAll();
  delete process.env.GGPIXAPI_API_KEY; // força mock pix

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
  const [pr] = await testDb.insert(products).values({ userId: u.id, name: "VIP" }).returning();
  productId = pr.id;
  const [f] = await testDb
    .insert(flows)
    .values({ userId: u.id, botId: b.id, name: "F" })
    .returning();
  const [v] = await testDb
    .insert(flowVersions)
    .values({ flowId: f.id, versionNumber: 1, status: "published" })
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

describe("createPixExecutor", () => {
  it("cria cobrança ligada à execução e popula payment vars", async () => {
    const out = await createPixExecutor.execute(ctx, {
      productId,
      amountCents: 4990,
      expiresInMinutes: 15,
    });
    expect(out).toEqual({ kind: "advance", handle: "success" });
    const pay = ctx.variables.payment as Record<string, unknown>;
    expect(pay.amount_cents).toBe(4990);
    expect(pay.amount_formatted).toBe("49,90");
    expect(typeof pay.pix_copy_paste).toBe("string");
    const [cob] = await testDb
      .select()
      .from(cobrancas)
      .where(eq(cobrancas.id, pay.id as string));
    expect(cob.flowExecutionId).toBe(executionId);
  });
});
