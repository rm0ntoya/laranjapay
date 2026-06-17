import { pgTable, uuid, text, integer, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { apiApps } from './api-apps';

export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  event: text('event').notNull(),
  payload: jsonb('payload').notNull(),
  targetUrl: text('target_url').notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byNext: index('webhook_deliveries_next_idx').on(t.nextAttemptAt),
  byApp: index('webhook_deliveries_app_idx').on(t.appId),
}));

export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
