// src/db/schema/funnel-jobs.ts
import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramBots } from './telegram-bots';
import { telegramContacts } from './telegram-contacts';

export const funnelJobKind = pgEnum('funnel_job_kind', ['upsell', 'downsell_general', 'downsell_pix', 'subscription_reminder', 'expiration_action']);
export const funnelJobStatus = pgEnum('funnel_job_status', ['pending', 'processing', 'done', 'cancelled', 'failed']);

export const funnelJobs = pgTable('funnel_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  saleId: uuid('sale_id'),
  kind: funnelJobKind('kind').notNull(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
  status: funnelJobStatus('status').notNull().default('pending'),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  due: index('funnel_jobs_due_idx').on(t.status, t.scheduledAt),
  byContactKind: index('funnel_jobs_contact_kind_idx').on(t.contactId, t.kind, t.status),
}));

export type FunnelJob = typeof funnelJobs.$inferSelect;
