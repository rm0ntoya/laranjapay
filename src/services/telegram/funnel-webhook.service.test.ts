import { describe, it, expect, beforeAll, vi, afterEach } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, funnelBots, telegramBotChats, messageLogs } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { criarFunnel, setAiModeEnabled } from "@/services/funnels/funnel.service";
import { atualizarStatus } from "@/services/funnels/funnel.service";
import { handleFunnelWebhook, logOutboundMessage } from "./funnel-webhook.service";
import * as aiRuntime from "@/services/funnels/ai-mode-runtime.service";
import * as classicRuntime from "@/services/funnels/funnel-runtime.service";

let botId: string;
let userId: string;
let secret: string;
beforeAll(async () => {
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 2).toString("base64");
  await ensureMigrated();
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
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

  const funnel = await criarFunnel(testDb, { userId: user.id, name: "F" });
  await testDb.insert(funnelBots).values({ userId: user.id, funnelId: funnel.id, botId });
  await atualizarStatus(testDb, user.id, funnel.id, "active");
});

const update = JSON.stringify({
  update_id: 1,
  message: { message_id: 1, text: "/start", chat: { id: 9 }, from: { id: 9, first_name: "Bo" } },
});

describe("handleFunnelWebhook", () => {
  afterEach(() => vi.restoreAllMocks());

  it("despacha pro motor de IA quando funil tem aiModeEnabled=true", async () => {
    const { user } = await createUser();
    const [bot] = await testDb
      .insert(telegramBots)
      .values({
        userId: user.id,
        name: "B-IA",
        tokenEncrypted: encryptSecret("1:TOK"),
        tokenMask: "****0",
        webhookSecret: "sec-ia",
        status: "active",
      })
      .returning();
    const funnel = await criarFunnel(testDb, { userId: user.id, name: "F-IA" });
    await testDb.insert(funnelBots).values({ userId: user.id, funnelId: funnel.id, botId: bot.id });
    await setAiModeEnabled(testDb, user.id, funnel.id, true);
    await atualizarStatus(testDb, user.id, funnel.id, "active");

    const aiSpy = vi.spyOn(aiRuntime, "handleAiModeEvent").mockResolvedValue(undefined);
    const classicSpy = vi.spyOn(classicRuntime, "handleFunnelEvent").mockResolvedValue(undefined);

    const r = await handleFunnelWebhook(testDb, {
      botId: bot.id,
      secret: "sec-ia",
      secretHeader: null,
      rawBody: JSON.stringify({
        update_id: 100,
        message: { message_id: 1, text: "oi", chat: { id: 1 }, from: { id: 1, first_name: "X" } },
      }),
    });

    expect(r.status).toBe(200);
    expect(aiSpy).toHaveBeenCalled();
    expect(classicSpy).not.toHaveBeenCalled();
  });

  it("401 com secret errado", async () => {
    expect(
      (
        await handleFunnelWebhook(testDb, {
          botId,
          secret: "errado",
          secretHeader: null,
          rawBody: update,
        })
      ).status,
    ).toBe(401);
  });
  it("200 com secret certo e header correspondente", async () => {
    expect(
      (
        await handleFunnelWebhook(testDb, {
          botId,
          secret,
          secretHeader: secret,
          rawBody: update,
        })
      ).status,
    ).toBe(200);
  });
  it("200 mesmo para update irrelevante", async () => {
    expect(
      (
        await handleFunnelWebhook(testDb, {
          botId,
          secret,
          secretHeader: null,
          rawBody: JSON.stringify({ update_id: 2 }),
        })
      ).status,
    ).toBe(200);
  });
  it("update my_chat_member salva o chat sem disparar handleFunnelEvent", async () => {
    const [bot] = await testDb
      .insert(telegramBots)
      .values({
        userId,
        name: "B",
        tokenEncrypted: "x",
        tokenMask: "****0",
        webhookSecret: "s123",
        status: "active",
      })
      .returning();
    const body = JSON.stringify({
      my_chat_member: {
        chat: { id: -100999, title: "Canal X", type: "channel" },
        new_chat_member: { status: "administrator", can_invite_users: true },
      },
    });
    const r = await handleFunnelWebhook(testDb, {
      botId: bot.id,
      secret: "s123",
      secretHeader: null,
      rawBody: body,
    });
    expect(r.status).toBe(200);
    const chats = await testDb
      .select()
      .from(telegramBotChats)
      .where(eq(telegramBotChats.botId, bot.id));
    expect(chats.length).toBe(1);
    expect(chats[0].chatTitle).toBe("Canal X");
  });
});

describe("logOutboundMessage", () => {
  it("logOutboundMessage grava direction=out em message_logs", async () => {
    // Limpar message_logs antes do teste para isolar
    await testDb.delete(messageLogs);
    await logOutboundMessage(testDb, {
      botId,
      chatId: "chat-1",
      kind: "text",
      contentJson: { text: "Oi!" },
    });
    const rows = await testDb
      .select()
      .from(messageLogs)
      .where(eq(messageLogs.botId, botId));
    expect(rows).toHaveLength(1);
    expect(rows[0].direction).toBe("out");
    expect(rows[0].contentJson).toEqual({ text: "Oi!" });
  });
});
