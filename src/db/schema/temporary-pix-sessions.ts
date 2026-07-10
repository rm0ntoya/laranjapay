import { pgTable, uuid, timestamp, text, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { temporaryPixKeys } from './temporary-pix-keys';

export const temporaryPixSessionStatus = pgEnum('temporary_pix_session_status', [
  'ACTIVE', 'CLOSING', 'CLOSED', 'FAILED',
]);

export const temporaryPixSessions = pgTable('temporary_pix_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  temporaryPixKeyId: uuid('temporary_pix_key_id').notNull().unique().references(() => temporaryPixKeys.id),
  status: temporaryPixSessionStatus('status').notNull().default('ACTIVE'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closeReason: text('close_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // Uma sessão ativa (ou em fechamento) por usuário — impede múltiplas sessões simultâneas (spec §7.3).
  uniqActivePerUser: uniqueIndex('uniq_active_temp_pix_session_per_user')
    .on(t.userId)
    .where(sql`${t.status} IN ('ACTIVE','CLOSING')`),
}));

export type TemporaryPixSession = typeof temporaryPixSessions.$inferSelect;
