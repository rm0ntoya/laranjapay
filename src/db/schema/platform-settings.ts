import { pgTable, text, boolean, timestamp } from 'drizzle-orm/pg-core';

export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey().default('global'),
  kycEnabled: boolean('kyc_enabled').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformSettingsRow = typeof platformSettings.$inferSelect;
