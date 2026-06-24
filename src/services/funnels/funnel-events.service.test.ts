import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, funnelEvents } from "@/db/schema";
import { criarFunnel } from "./funnel.service";
import { logEvent, upsertContact } from "./funnel-events.service";
import type { NormalizedEvent } from "@/lib/telegram/types";

let userId: string;
let funnelId: string;
let botId: string;
const ev: NormalizedEvent = {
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
beforeAll(async () => {
  await ensureMigrated();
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
});

describe("funnel-events.service", () => {
  it("upsertContact é idempotente por bot+telegramUserId", async () => {
    const c1 = await upsertContact(testDb, { userId, botId, ev });
    const c2 = await upsertContact(testDb, { userId, botId, ev });
    expect(c2.id).toBe(c1.id);
  });
  it("logEvent insere evento", async () => {
    await logEvent(testDb, { userId, funnelId, type: "telegram.start" });
    const rows = await testDb
      .select()
      .from(funnelEvents)
      .where(eq(funnelEvents.funnelId, funnelId));
    expect(rows.length).toBe(1);
    expect(rows[0].type).toBe("telegram.start");
  });
});
