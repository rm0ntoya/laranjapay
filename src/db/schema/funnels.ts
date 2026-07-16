import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum, boolean } from 'drizzle-orm/pg-core';
import { users } from './users';
import type { FunnelConfig } from '@/domain/funnel/config-types';

export const funnelStatus = pgEnum('funnel_status', ['draft', 'active', 'paused', 'archived']);
export const funnelCountry = pgEnum('funnel_country', ['BR', 'GLOBAL']);

export const funnels = pgTable('funnels', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  description: text('description'),
  status: funnelStatus('status').notNull().default('draft'),
  country: funnelCountry('country').notNull().default('BR'),
  configJson: jsonb('config_json').$type<FunnelConfig>().notNull(),
  aiModeEnabled: boolean('ai_mode_enabled').notNull().default(false),
  aiApiKeyEncrypted: text('ai_api_key_encrypted'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('funnels_user_idx').on(t.userId, t.createdAt),
}));

export type Funnel = typeof funnels.$inferSelect;
