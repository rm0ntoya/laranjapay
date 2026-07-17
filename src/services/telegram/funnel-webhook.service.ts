import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { telegramBots, messageLogs } from "@/db/schema";
import { normalizeUpdate } from "@/lib/telegram/normalize";
import { handleFunnelEvent } from "@/services/funnels/funnel-runtime.service";
import { upsertBotChat } from "@/services/telegram-bot-chats.service";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function handleFunnelWebhook(
  db: DB,
  input: { botId: string; secret: string; secretHeader: string | null; rawBody: string },
): Promise<{ status: number }> {
  const [bot] = await db.select().from(telegramBots).where(eq(telegramBots.id, input.botId));
  if (!bot || !safeEqual(input.secret, bot.webhookSecret)) return { status: 401 };
  // Telegram envia o secret_token configurado no setWebhook; se vier, exigimos casar.
  if (input.secretHeader && !safeEqual(input.secretHeader, bot.webhookSecret))
    return { status: 401 };
  if (bot.status !== "active") return { status: 200 }; // pausado: ack sem processar

  let raw: unknown;
  try {
    raw = JSON.parse(input.rawBody);
  } catch {
    return { status: 200 };
  }
  if ((raw as { my_chat_member?: unknown }).my_chat_member) {
    try {
      await upsertBotChat(
        db,
        bot.id,
        (raw as { my_chat_member: Parameters<typeof upsertBotChat>[2] }).my_chat_member,
      );
    } catch (e) {
      console.error("[funnel-webhook] upsertBotChat falhou", e);
    }
    return { status: 200 };
  }

  const ev = normalizeUpdate(raw);
  if (!ev) return { status: 200 };

  await db.insert(messageLogs).values({
    botId: bot.id,
    chatId: ev.chatId,
    direction: "in",
    kind: ev.kind,
    contentJson: { text: ev.text, callbackData: ev.callbackData },
  });

  try {
    const { getActiveFunnelForBot } = await import("@/services/funnels/funnel-runtime.service");
    const funnel = await getActiveFunnelForBot(db, bot.id);
    if (funnel?.aiModeEnabled) {
      const { handleAiModeEvent } = await import("@/services/funnels/ai-mode-runtime.service");
      await handleAiModeEvent(db, { botId: bot.id, ev });
    } else {
      await handleFunnelEvent(db, { botId: bot.id, ev });
    }
  } catch (e) {
    console.error("[funnel-webhook] dispatch falhou", e);
  }
  return { status: 200 };
}

export async function logOutboundMessage(
  db: DB,
  input: { botId: string; chatId: string; kind: string; contentJson: Record<string, unknown> },
): Promise<void> {
  await db.insert(messageLogs).values({
    botId: input.botId,
    chatId: input.chatId,
    direction: "out",
    kind: input.kind,
    contentJson: input.contentJson,
  });
}
