import { eq, and } from "drizzle-orm";
import type { DB } from "@/db/client";
import { funnelEvents, telegramContacts, type TelegramContact } from "@/db/schema";
import type { NormalizedEvent } from "@/lib/telegram/types";

export async function logEvent(
  db: DB,
  e: {
    userId: string;
    funnelId: string;
    botId?: string | null;
    contactId?: string | null;
    saleId?: string | null;
    type: string;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(funnelEvents).values({
    userId: e.userId,
    funnelId: e.funnelId,
    botId: e.botId ?? null,
    contactId: e.contactId ?? null,
    saleId: e.saleId ?? null,
    type: e.type,
    payloadJson: e.payload ?? {},
  });
}

export async function upsertContact(
  db: DB,
  input: { userId: string; botId: string; ev: NormalizedEvent },
): Promise<TelegramContact> {
  const { userId, botId, ev } = input;
  const [existing] = await db
    .select()
    .from(telegramContacts)
    .where(
      and(
        eq(telegramContacts.botId, botId),
        eq(telegramContacts.telegramUserId, ev.telegramUserId),
      ),
    );
  if (existing) {
    const [u] = await db
      .update(telegramContacts)
      .set({ chatId: ev.chatId, lastMessageAt: new Date(), updatedAt: new Date() })
      .where(eq(telegramContacts.id, existing.id))
      .returning();
    return u;
  }
  const [c] = await db
    .insert(telegramContacts)
    .values({
      userId,
      botId,
      telegramUserId: ev.telegramUserId,
      chatId: ev.chatId,
      firstName: ev.firstName,
      lastName: ev.lastName,
      username: ev.username,
      languageCode: ev.languageCode,
      lastMessageAt: new Date(),
    })
    .returning();
  return c;
}
