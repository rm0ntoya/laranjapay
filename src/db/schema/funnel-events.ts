// src/db/schema/funnel-events.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';

export const funnelEvents = pgTable('funnel_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id'),
  contactId: uuid('contact_id'),
  saleId: uuid('sale_id'),
  type: text('type').notNull(),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byFunnelType: index('funnel_events_funnel_type_idx').on(t.funnelId, t.type, t.createdAt),
}));

export type FunnelEvent = typeof funnelEvents.$inferSelect;
