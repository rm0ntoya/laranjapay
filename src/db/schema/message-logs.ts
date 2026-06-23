// src/db/schema/message-logs.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { telegramBots } from './telegram-bots';

export const messageLogs = pgTable('message_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  chatId: text('chat_id').notNull(),
  direction: text('direction').notNull(),   // 'in' | 'out'
  kind: text('kind').notNull(),             // text | photo | callback
  contentJson: jsonb('content_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byBot: index('message_logs_bot_idx').on(t.botId, t.createdAt),
}));

export type MessageLog = typeof messageLogs.$inferSelect;
