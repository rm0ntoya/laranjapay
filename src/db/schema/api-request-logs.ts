import { pgTable, uuid, text, integer, timestamp, index } from 'drizzle-orm/pg-core';
import { apiApps } from './api-apps';

export const apiRequestLogs = pgTable('api_request_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull(),
  method: text('method').notNull().default('GET'),
  statusCode: integer('status_code').notNull(),
  durationMs: integer('duration_ms'),
  ip: text('ip'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byApp: index('api_request_logs_app_idx').on(t.appId, t.createdAt),
}));

export type ApiRequestLog = typeof apiRequestLogs.$inferSelect;
