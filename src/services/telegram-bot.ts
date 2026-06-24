import { eq, and, desc } from "drizzle-orm";
import { nanoid } from "nanoid";
import type { DB } from "@/db/client";
import type { TelegramClient } from "@/lib/telegram/types";
import { telegramBots, type TelegramBot } from "@/db/schema";
import { encryptSecret, decryptSecret, maskToken } from "@/lib/crypto/secret-box";
import { NotFoundError, DomainError } from "@/lib/errors";

export interface BotView {
  id: string;
  name: string;
  username: string | null;
  tokenMask: string;
  status: TelegramBot["status"];
  defaultFlowId: string | null;
  createdAt: Date;
}

function toView(b: TelegramBot): BotView {
  return {
    id: b.id,
    name: b.name,
    username: b.username,
    tokenMask: b.tokenMask,
    status: b.status,
    defaultFlowId: b.defaultFlowId,
    createdAt: b.createdAt,
  };
}

export async function criarBot(
  db: DB,
  tg: TelegramClient,
  input: { userId: string; name: string; token: string },
): Promise<BotView> {
  const token = input.token.trim();
  if (!token.includes(":"))
    throw new DomainError("token do BotFather inválido", "INVALID_BOT_TOKEN");
  let me: { id: number; username: string };
  try {
    me = await tg.getMe();
  } catch {
    throw new DomainError("token rejeitado pelo Telegram", "INVALID_BOT_TOKEN");
  }
  const [row] = await db
    .insert(telegramBots)
    .values({
      userId: input.userId,
      name: input.name,
      username: me.username,
      telegramBotId: String(me.id),
      tokenEncrypted: encryptSecret(token),
      tokenMask: maskToken(token),
      webhookSecret: nanoid(32),
    })
    .returning();
  return toView(row);
}

export async function listarBots(db: DB, userId: string): Promise<BotView[]> {
  const rows = await db
    .select()
    .from(telegramBots)
    .where(eq(telegramBots.userId, userId))
    .orderBy(desc(telegramBots.createdAt));
  return rows.map(toView);
}

async function requireOwned(db: DB, userId: string, botId: string): Promise<TelegramBot> {
  const [b] = await db
    .select()
    .from(telegramBots)
    .where(and(eq(telegramBots.id, botId), eq(telegramBots.userId, userId)));
  if (!b) throw new NotFoundError("bot não encontrado");
  return b;
}

export async function obterBot(db: DB, userId: string, botId: string): Promise<BotView> {
  return toView(await requireOwned(db, userId, botId));
}

export async function pausarBot(
  db: DB,
  userId: string,
  botId: string,
  status: "active" | "paused",
): Promise<BotView> {
  await requireOwned(db, userId, botId);
  const [b] = await db
    .update(telegramBots)
    .set({ status, updatedAt: new Date() })
    .where(eq(telegramBots.id, botId))
    .returning();
  return toView(b);
}

export async function excluirBot(db: DB, userId: string, botId: string): Promise<void> {
  await requireOwned(db, userId, botId);
  await db.delete(telegramBots).where(eq(telegramBots.id, botId));
}

export async function setupWebhook(
  db: DB,
  userId: string,
  botId: string,
): Promise<{ url: string }> {
  const bot = await requireOwned(db, userId, botId);
  const { telegramFor } = await import("@/lib/telegram/client");
  const { decryptSecret } = await import("@/lib/crypto/secret-box");
  const tg = telegramFor(decryptSecret(bot.tokenEncrypted));
  const base = process.env.APP_URL ?? "";
  const url = `${base}/api/telegram/webhook/${bot.id}/${bot.webhookSecret}`;
  await tg.setWebhook(url, bot.webhookSecret);
  return { url };
}

/** USO INTERNO (webhook/engine). Nunca exponha em server fn. */
export async function getBotDecryptedToken(
  db: DB,
  botId: string,
): Promise<{ bot: TelegramBot; token: string }> {
  const [b] = await db.select().from(telegramBots).where(eq(telegramBots.id, botId));
  if (!b) throw new NotFoundError("bot não encontrado");
  return { bot: b, token: decryptSecret(b.tokenEncrypted) };
}
