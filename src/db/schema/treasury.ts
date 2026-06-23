import { pgTable, uuid, bigint, text, timestamp, pgEnum, index, doublePrecision } from 'drizzle-orm/pg-core';

// saque de tesouraria BRL -> USDT(BSC) via GGPix /crypto/withdraw (admin-only).
export const treasuryWithdrawalStatus = pgEnum('treasury_withdrawal_status', [
  'pending', 'paid', 'failed', 'canceled',
]);

export const treasuryWithdrawals = pgTable('treasury_withdrawals', {
  id: uuid('id').defaultRandom().primaryKey(),
  // idempotência da chamada ao GGPix
  externalId: text('external_id').notNull().unique(),
  providerRef: text('provider_ref'),
  amountBrlCents: bigint('amount_brl_cents', { mode: 'number' }).notNull(),
  walletAddress: text('wallet_address').notNull(),
  walletId: text('wallet_id'),
  status: treasuryWithdrawalStatus('status').notNull().default('pending'),
  estimatedUsdt: doublePrecision('estimated_usdt'),
  actualUsdt: doublePrecision('actual_usdt'),
  txHash: text('tx_hash'),
  failureReason: text('failure_reason'),
  createdByUserId: uuid('created_by_user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byStatus: index('treasury_withdrawals_status_idx').on(t.status, t.createdAt),
}));

export type TreasuryWithdrawal = typeof treasuryWithdrawals.$inferSelect;
