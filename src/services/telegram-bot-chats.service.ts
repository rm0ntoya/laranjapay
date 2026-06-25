import { eq, and } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { TelegramClient } from "@/lib/telegram/types";
import { telegramBotChats, telegramBots, type TelegramBotChat } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

interface RawMyChatMember {
  chat: { id: number; title?: string; type: string };
  new_chat_member: { status: string; can_invite_users?: boolean; can_restrict_members?: boolean };
}

const VALID_CHAT_TYPES = ["group", "supergroup", "channel"] as const;
const VALID_STATUSES = ["member", "administrator", "left", "kicked"] as const;

function mapChatType(t: string): TelegramBotChat["chatType"] {
  return (VALID_CHAT_TYPES as readonly string[]).includes(t) ? (t as TelegramBotChat["chatType"]) : "group";
}
function mapStatus(s: string): TelegramBotChat["status"] {
  if ((VALID_STATUSES as readonly string[]).includes(s)) return s as TelegramBotChat["status"];
  return s === "creator" ? "administrator" : s === "restricted" ? "member" : "left";
}

export async function upsertBotChat(db: DB, botId: string, raw: RawMyChatMember): Promise<void> {
  const chatId = String(raw.chat.id);
  const status = mapStatus(raw.new_chat_member.status);
  const existing = await db
    .select({ id: telegramBotChats.id })
    .from(telegramBotChats)
    .where(and(eq(telegramBotChats.botId, botId), eq(telegramBotChats.chatId, chatId)));
  const values = {
    chatTitle: raw.chat.title ?? null,
    chatType: mapChatType(raw.chat.type),
    status,
    canInviteUsers: raw.new_chat_member.can_invite_users ?? null,
    canRestrictMembers: raw.new_chat_member.can_restrict_members ?? null,
    lastSeenAt: new Date(),
  };
  if (existing.length > 0) {
    await db.update(telegramBotChats).set(values).where(eq(telegramBotChats.id, existing[0].id));
  } else {
    await db.insert(telegramBotChats).values({ botId, chatId, ...values });
  }
}

async function requireBotOwned(db: DB, userId: string, botId: string) {
  const [b] = await db
    .select()
    .from(telegramBots)
    .where(and(eq(telegramBots.id, botId), eq(telegramBots.userId, userId)));
  if (!b) throw new NotFoundError("bot não encontrado");
  return b;
}

export async function listarChatsDoBot(db: DB, userId: string, botId: string): Promise<TelegramBotChat[]> {
  await requireBotOwned(db, userId, botId);
  return db.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
}

export async function atualizarChatsDoBot(
  db: DB,
  tg: TelegramClient,
  userId: string,
  botId: string,
): Promise<void> {
  const bot = await requireBotOwned(db, userId, botId);
  const chats = await db.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
  for (const chat of chats) {
    try {
      const r = await tg.getChatMember(chat.chatId, bot.telegramBotId ?? "");
      await db
        .update(telegramBotChats)
        .set({
          status: mapStatus(r.status),
          canInviteUsers: r.canInviteUsers ?? null,
          canRestrictMembers: r.canRestrictMembers ?? null,
          lastSeenAt: new Date(),
        })
        .where(eq(telegramBotChats.id, chat.id));
    } catch (e) {
      console.error(`[telegram-bot-chats] getChatMember falhou para chat ${chat.chatId}`, e);
    }
  }
}
