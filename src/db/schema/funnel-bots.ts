import { pgTable, uuid, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramBots } from './telegram-bots';

export const funnelBots = pgTable('funnel_bots', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniq: uniqueIndex('funnel_bots_funnel_bot_uq').on(t.funnelId, t.botId),
  byBot: index('funnel_bots_bot_idx').on(t.botId),
}));

export type FunnelBot = typeof funnelBots.$inferSelect;
