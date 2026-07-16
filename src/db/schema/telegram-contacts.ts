import { pgTable, uuid, text, jsonb, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { telegramBots } from './telegram-bots';

export const telegramContacts = pgTable('telegram_contacts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  telegramUserId: text('telegram_user_id').notNull(),
  chatId: text('chat_id').notNull(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  username: text('username'),
  languageCode: text('language_code'),
  email: text('email'),
  phone: text('phone'),
  state: text('state'),
  city: text('city'),
  origin: text('origin'),                               // start_parameter capturado
  affiliateCode: text('affiliate_code'),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
  aiDegradedAt: timestamp('ai_degraded_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqPerBot: uniqueIndex('telegram_contacts_bot_user_uq').on(t.botId, t.telegramUserId),
  byBot: index('telegram_contacts_bot_idx').on(t.botId, t.createdAt),
}));

export type TelegramContact = typeof telegramContacts.$inferSelect;
