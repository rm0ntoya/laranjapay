import { pgTable, uuid, text, boolean, timestamp, uniqueIndex, pgEnum } from 'drizzle-orm/pg-core';
import { telegramBots } from './telegram-bots';

export const botChatType = pgEnum('telegram_bot_chat_type', ['group', 'supergroup', 'channel']);
export const botChatStatus = pgEnum('telegram_bot_chat_status', ['member', 'administrator', 'left', 'kicked']);

export const telegramBotChats = pgTable('telegram_bot_chats', {
  id: uuid('id').defaultRandom().primaryKey(),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  chatId: text('chat_id').notNull(),
  chatTitle: text('chat_title'),
  chatType: botChatType('chat_type').notNull(),
  status: botChatStatus('status').notNull(),
  canInviteUsers: boolean('can_invite_users'),
  canRestrictMembers: boolean('can_restrict_members'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniq: uniqueIndex('telegram_bot_chats_bot_chat_uq').on(t.botId, t.chatId),
}));

export type TelegramBotChat = typeof telegramBotChats.$inferSelect;
