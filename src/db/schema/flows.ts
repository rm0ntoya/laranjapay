import { pgTable, uuid, text, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { telegramBots } from './telegram-bots';

export const flowStatus = pgEnum('flow_status', ['draft', 'published', 'paused', 'archived']);

export const flows = pgTable('flows', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  name: text('name').notNull(),
  description: text('description'),
  status: flowStatus('status').notNull().default('draft'),
  publishedVersionId: uuid('published_version_id'),   // FK lógica para flow_versions
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byBot: index('flows_bot_idx').on(t.botId, t.createdAt),
}));

export type Flow = typeof flows.$inferSelect;
