import { pgTable, uuid, text, timestamp, integer, pgEnum, index, check, uniqueIndex, bigint, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { transacoes } from './transacoes';

/**
 * Sistema NOVO e PARALELO ao de chave Pix temporária da Asaas (temporary_pix_keys/…),
 * agora sobre a Efí (efipay). O sistema Asaas continua rodando intocado — nada aqui
 * substitui ou reaproveita as tabelas/enums dele. Prefixo `efi_` em tudo.
 *
 * Máquina de estados espelha a do sistema Asaas (comprovada em produção), só re-enumerada
 * pra não colidir com o pgEnum temporary_pix_key_status.
 */
export const efiPixKeyStatus = pgEnum('efi_pix_key_status', [
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING',
  'DELETION_REQUESTED', 'DELETED', 'RETIRED', 'ERROR',
]);

/**
 * Pool de EVPs reais da Efí. Uma linha nunca é apagada — mesmo após RETIRED o registro
 * permanece pra conciliação/auditoria e pra localizar Pix tardios. Uma chave que chegou a
 * ASSIGNED jamais volta pra AVAILABLE nem é entregue a outro usuário.
 *
 * Na Efí, a "chave" EVP devolvida é tanto o identificador quanto a própria chave Pix (um
 * UUID), então `provider_key_id` guarda esse valor único (diferente da Asaas, que separava
 * id interno e a chave).
 */
export const efiPixKeys = pgTable('efi_pix_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerKeyId: text('provider_key_id').unique(),
  status: efiPixKeyStatus('status').notNull().default('CREATING'),

  assignedUserId: uuid('assigned_user_id').references(() => users.id),
  // Denormalizado (sem FK): a fonte de verdade da sessão é efi_pix_key_sessions.efi_pix_key_id.
  // Evita FK circular entre as duas tabelas.
  assignedSessionId: uuid('assigned_session_id'),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  retiredAt: timestamp('retired_at', { withTimezone: true }),

  createAttempts: integer('create_attempts').notNull().default(0),
  deleteAttempts: integer('delete_attempts').notNull().default(0),
  lastError: text('last_error'),
}, (t) => ({
  available: index('efi_keys_available_idx').on(t.status, t.activatedAt),
  expiring: index('efi_keys_expiry_idx').on(t.expiresAt),
  byUser: index('efi_keys_user_idx').on(t.assignedUserId, t.status),
  assignedFieldsConsistent: check(
    'efi_keys_assigned_fields_consistent',
    sql`(${t.status} IN ('ASSIGNED','EXPIRING','DELETION_REQUESTED','DELETED','RETIRED')) OR (${t.assignedUserId} IS NULL AND ${t.assignedSessionId} IS NULL)`,
  ),
}));

export type EfiPixKey = typeof efiPixKeys.$inferSelect;

export const efiPixKeySessionStatus = pgEnum('efi_pix_key_session_status', [
  'ACTIVE', 'CLOSING', 'CLOSED', 'FAILED',
]);

export const efiPixKeySessions = pgTable('efi_pix_key_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  efiPixKeyId: uuid('efi_pix_key_id').notNull().unique().references(() => efiPixKeys.id),
  status: efiPixKeySessionStatus('status').notNull().default('ACTIVE'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closeReason: text('close_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // Uma sessão ativa (ou em fechamento) por usuário — impede múltiplas sessões simultâneas.
  uniqActivePerUser: uniqueIndex('uniq_active_efi_pix_session_per_user')
    .on(t.userId)
    .where(sql`${t.status} IN ('ACTIVE','CLOSING')`),
}));

export type EfiPixKeySession = typeof efiPixKeySessions.$inferSelect;

export const efiPixReceiptClassification = pgEnum('efi_pix_receipt_classification', [
  'VALID_IN_WINDOW', 'VALID_DURING_DELETION_GRACE', 'LATE_AFTER_EXPIRATION', 'ORPHAN_KEY',
]);

/**
 * Um Pix recebido numa chave temporária Efí. efiPixKeyId/userId ficam NULL só no caso
 * ORPHAN_KEY (chave não encontrada em nenhuma linha). transacaoId é preenchido quando o
 * crédito no ledger é efetivado (Task B).
 *
 * Diferenças vs. o receipt da Asaas (limitações do payload de webhook da Efí):
 *  - SEM provider_fee_cents: o webhook da Efí não expõe a tarifa cobrada por transação
 *    (a Asaas mandava chargedFeeValue). Só bookkeeping de margem faltaria — omitido.
 *  - SEM campos estruturados de pagador (nome/banco/doc): o payload da Efí traz apenas
 *    `infoPagador`, um texto livre do pagador — guardado como está em `payer_info`.
 */
export const efiPixKeyReceipts = pgTable('efi_pix_key_receipts', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerTransactionId: text('provider_transaction_id').notNull().unique(),
  endToEndId: text('end_to_end_id').notNull().unique(),

  efiPixKeyId: uuid('efi_pix_key_id').references(() => efiPixKeys.id),
  efiPixKeySessionId: uuid('efi_pix_key_session_id').references(() => efiPixKeySessions.id),
  userId: uuid('user_id').references(() => users.id),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),

  addressKey: text('address_key').notNull(),
  grossAmountCents: bigint('gross_amount_cents', { mode: 'number' }).notNull(),
  // Tarifa da PLATAFORMA (schedule dedicado) repassada ao usuário — descontada do bruto
  // pra chegar em netAmountCents. Pode ser 0 se o admin nunca configurou.
  platformFeeCents: bigint('platform_fee_cents', { mode: 'number' }).notNull().default(0),
  netAmountCents: bigint('net_amount_cents', { mode: 'number' }).notNull(),
  effectiveAt: timestamp('effective_at', { withTimezone: true }),
  classification: efiPixReceiptClassification('classification').notNull(),
  // Texto livre do pagador (Efí `infoPagador`) — NÃO é dado estruturado de KYC.
  payerInfo: text('payer_info'),
  rawTransaction: jsonb('raw_transaction').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('efi_pix_receipts_user_idx').on(t.userId, t.createdAt),
  byKey: index('efi_pix_receipts_key_idx').on(t.addressKey, t.createdAt),
  needsCredit: index('efi_pix_receipts_needs_credit_idx').on(t.transacaoId),
}));

export type EfiPixKeyReceipt = typeof efiPixKeyReceipts.$inferSelect;
