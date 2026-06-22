import { pgTable, uuid, text, integer, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users';

export const securityKeys = pgTable('security_keys', {
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  keyHash: text('key_hash').notNull(),              // Argon2id hash do PIN de 6 dígitos
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id'),
  action: text('action').notNull(),
  resource: text('resource'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  result: text('result').notNull(),                 // 'success' | 'failure'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  entityType: text('entity_type'),
  entityId: text('entity_id'),
  oldValue: jsonb('old_value'),
  newValue: jsonb('new_value'),
  reason: text('reason'),
});
