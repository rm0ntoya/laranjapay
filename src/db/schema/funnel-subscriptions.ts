import { pgTable, uuid, text, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramContacts } from './telegram-contacts';

export const subStatus = pgEnum('funnel_subscription_status', ['active', 'expiring', 'expired', 'cancelled']);

export const funnelSubscriptions = pgTable('funnel_subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  planId: text('plan_id').notNull(),
  status: subStatus('status').notNull().default('active'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byContact: index('funnel_subscriptions_contact_idx').on(t.contactId, t.status),
  byPeriodEnd: index('funnel_subscriptions_period_idx').on(t.status, t.currentPeriodEnd),
}));

export type FunnelSubscription = typeof funnelSubscriptions.$inferSelect;
