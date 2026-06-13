import { pgTable, uuid, text, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const kycSessions = pgTable('kyc_sessions', {
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  diditSessionId: text('didit_session_id').notNull(),
  diditStatus: text('didit_status').notNull(),
  decisionSummary: jsonb('decision_summary'),
  url: text('url'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type KycSession = typeof kycSessions.$inferSelect;
