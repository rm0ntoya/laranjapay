import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, messageLogs } from "@/db/schema";
import { handleTelegramUpdate } from "./handle-telegram-update";

let botId: string;
let secret: string;
beforeAll(async () => {
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 2).toString("base64");
  await ensureMigrated();
  await truncateAll();
  const { encryptSecret } = await import("@/lib/crypto/secret-box");
  const { user } = await createUser();
  secret = "sekret123";
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId: user.id,
      name: "B",
      tokenEncrypted: encryptSecret("1:TOK"),
      tokenMask: "****0",
      webhookSecret: secret,
      status: "active",
    })
    .returning();
  botId = b.id;
});

const update = JSON.stringify({
  update_id: 1,
  message: { message_id: 1, text: "/start", chat: { id: 9 }, from: { id: 9, first_name: "Bo" } },
});

describe("handleTelegramUpdate", () => {
  it("401 com secret errado", async () => {
    expect(
      (
        await handleTelegramUpdate(testDb, {
          botId,
          secret: "errado",
          secretHeader: null,
          rawBody: update,
        })
      ).status,
    ).toBe(401);
  });
  it("200 com secret certo", async () => {
    expect(
      (await handleTelegramUpdate(testDb, { botId, secret, secretHeader: secret, rawBody: update }))
        .status,
    ).toBe(200);
  });
  it("200 mesmo para update irrelevante", async () => {
    expect(
      (
        await handleTelegramUpdate(testDb, {
          botId,
          secret,
          secretHeader: null,
          rawBody: JSON.stringify({ update_id: 2 }),
        })
      ).status,
    ).toBe(200);
  });
  it("401 quando path secret certo mas header secret errado", async () => {
    expect(
      (
        await handleTelegramUpdate(testDb, {
          botId,
          secret,
          secretHeader: "wrong-header-value",
          rawBody: update,
        })
      ).status,
    ).toBe(401);
  });
  it("200 e sem processar quando bot está pausado", async () => {
    const before = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, botId));
    await testDb.update(telegramBots).set({ status: "paused" }).where(eq(telegramBots.id, botId));
    try {
      const res = await handleTelegramUpdate(testDb, {
        botId,
        secret,
        secretHeader: secret,
        rawBody: update,
      });
      expect(res.status).toBe(200);
      const after = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, botId));
      expect(after.length).toBe(before.length); // pausado: nenhum log novo foi gravado
    } finally {
      await testDb.update(telegramBots).set({ status: "active" }).where(eq(telegramBots.id, botId));
    }
  });
});
