// src/services/funnels/funnel-jobs.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, telegramContacts, funnelJobs } from "@/db/schema";
import { criarFunnel } from "./funnel.service";
import { scheduleJob, cancelJobs, processDueJobs } from "./funnel-jobs.service";

let userId: string;
let funnelId: string;
let botId: string;
let contactId: string;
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
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "1", chatId: "1" })
    .returning();
  contactId = c.id;
});

describe("funnel-jobs.service", () => {
  it("processa um downsell_general já vencido marcando-o done", async () => {
    const past = new Date(Date.now() - 60_000);
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: past,
    });

    const r = await processDueJobs(testDb);
    expect(r.processed).toBeGreaterThanOrEqual(1);

    const [row] = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    expect(row.status).toBe("done");
  });

  it("cancelJobs cancela pendentes do contato para os kinds dados", async () => {
    const future = new Date(Date.now() + 600_000);
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "upsell",
      scheduledAt: future,
    });
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: future,
    });
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "subscription_reminder",
      scheduledAt: future,
    });

    const count = await cancelJobs(testDb, { contactId, kinds: ["upsell", "downsell_general"] });
    expect(count).toBe(2);

    const rows = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    const cancelled = rows.filter((r) => r.status === "cancelled");
    const stillPending = rows.filter((r) => r.status === "pending");
    expect(cancelled).toHaveLength(2);
    expect(stillPending).toHaveLength(1);
    expect(stillPending[0].kind).toBe("subscription_reminder");
  });

  it("claim atômico: job já done não é reprocessado", async () => {
    const past = new Date(Date.now() - 60_000);
    const job = await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "upsell",
      scheduledAt: past,
    });
    await testDb.update(funnelJobs).set({ status: "done" }).where(eq(funnelJobs.id, job.id));

    const r = await processDueJobs(testDb);
    expect(r.processed).toBe(0);

    const [row] = await testDb.select().from(funnelJobs).where(eq(funnelJobs.id, job.id));
    expect(row.status).toBe("done");
  });
});
