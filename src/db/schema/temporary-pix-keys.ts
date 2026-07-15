import { pgTable, uuid, text, timestamp, integer, boolean, pgEnum, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const temporaryPixKeyStatus = pgEnum('temporary_pix_key_status', [
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING',
  'DELETION_REQUESTED', 'DELETED', 'RETIRED', 'ERROR',
]);

/**
 * Pool de EVPs reais da Asaas (spec §5.1, §6.1). Uma linha nunca é apagada — mesmo depois
 * de RETIRED, o registro permanece pra conciliação/auditoria e pra localizar Pix tardios
 * (assigned_user_id só é limpo quando o status sai da família ASSIGNED/EXPIRING/... — ver
 * CHECK abaixo). Uma chave que chegou a ASSIGNED jamais volta pra AVAILABLE nem é entregue
 * a outro usuário (regra fundamental do spec §5.2).
 */
export const temporaryPixKeys = pgTable('temporary_pix_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerKeyId: text('provider_key_id').unique(),
  pixKey: text('pix_key').unique(),
  status: temporaryPixKeyStatus('status').notNull().default('CREATING'),

  assignedUserId: uuid('assigned_user_id').references(() => users.id),
  // Denormalizado (sem FK): a fonte de verdade da sessão é temporary_pix_sessions.temporary_pix_key_id.
  // Evita FK circular entre as duas tabelas.
  assignedSessionId: uuid('assigned_session_id'),

  providerStatus: text('provider_status'),
  canBeDeleted: boolean('can_be_deleted'),
  cannotBeDeletedReason: text('cannot_be_deleted_reason'),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  retiredAt: timestamp('retired_at', { withTimezone: true }),

  createAttempts: integer('create_attempts').notNull().default(0),
  deleteAttempts: integer('delete_attempts').notNull().default(0),
  lastErrorCode: text('last_error_code'),
  lastErrorMessage: text('last_error_message'),
}, (t) => ({
  available: index('temp_keys_available_idx').on(t.status, t.activatedAt),
  expiring: index('temp_keys_expiry_idx').on(t.expiresAt),
  byUser: index('temp_keys_user_idx').on(t.assignedUserId, t.status),
  assignedFieldsConsistent: check(
    'temp_keys_assigned_fields_consistent',
    sql`(${t.status} IN ('ASSIGNED','EXPIRING','DELETION_REQUESTED','DELETED','RETIRED')) OR (${t.assignedUserId} IS NULL AND ${t.assignedSessionId} IS NULL)`,
  ),
}));

export type TemporaryPixKey = typeof temporaryPixKeys.$inferSelect;
