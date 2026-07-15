import { pgTable, uuid, text, timestamp, bigint, pgEnum, index, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users';
import { temporaryPixKeys } from './temporary-pix-keys';
import { temporaryPixSessions } from './temporary-pix-sessions';
import { transacoes } from './transacoes';

export const temporaryPixReceiptClassification = pgEnum('temporary_pix_receipt_classification', [
  'VALID_IN_WINDOW', 'VALID_DURING_DELETION_GRACE', 'LATE_AFTER_EXPIRATION', 'ORPHAN_KEY',
]);

/**
 * Um Pix recebido numa chave temporária (spec §6.4). temporaryPixKeyId/userId ficam NULL
 * só no caso ORPHAN_KEY (addressKey não encontrada em nenhuma chave — histórico incluso).
 * transacaoId é preenchido quando o crédito no ledger é efetivado (creditCashIn) — pode
 * ficar NULL temporariamente se o crédito falhar após o receipt já ter sido inserido (job
 * de reconciliação, Task 11, repara esse caso).
 */
export const temporaryPixKeyReceipts = pgTable('temporary_pix_key_receipts', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerTransactionId: text('provider_transaction_id').notNull().unique(),
  endToEndId: text('end_to_end_id').notNull().unique(),

  temporaryPixKeyId: uuid('temporary_pix_key_id').references(() => temporaryPixKeys.id),
  temporaryPixSessionId: uuid('temporary_pix_session_id').references(() => temporaryPixSessions.id),
  userId: uuid('user_id').references(() => users.id),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),

  addressKey: text('address_key').notNull(),
  grossAmountCents: bigint('gross_amount_cents', { mode: 'number' }).notNull(),
  // Custo REAL cobrado pela Asaas nesta transação (transaction.chargedFeeValue) — só
  // bookkeeping de margem, nunca descontado do usuário.
  providerFeeCents: bigint('provider_fee_cents', { mode: 'number' }).notNull().default(0),
  // Tarifa da PLATAFORMA (schedule dedicado, Task 2b) repassada ao usuário — é isso que
  // é descontado do bruto pra chegar em netAmountCents. Pode ser 0 se o admin nunca configurou.
  platformFeeCents: bigint('platform_fee_cents', { mode: 'number' }).notNull().default(0),
  netAmountCents: bigint('net_amount_cents', { mode: 'number' }).notNull(),
  effectiveAt: timestamp('effective_at', { withTimezone: true }),
  classification: temporaryPixReceiptClassification('classification').notNull(),
  rawTransaction: jsonb('raw_transaction').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('temp_pix_receipts_user_idx').on(t.userId, t.createdAt),
  byKey: index('temp_pix_receipts_key_idx').on(t.addressKey, t.createdAt),
  needsCredit: index('temp_pix_receipts_needs_credit_idx').on(t.transacaoId),
}));

export type TemporaryPixKeyReceipt = typeof temporaryPixKeyReceipts.$inferSelect;
