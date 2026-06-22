import { pgTable, uuid, bigint, text, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { affiliates } from './affiliates';

export const withdrawalStatus = pgEnum('withdrawal_status', ['solicitado', 'aprovado', 'pago', 'recusado']);

export const affiliateWithdrawals = pgTable('affiliate_withdrawals', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  pixKey: text('pix_key').notNull(),
  status: withdrawalStatus('status').notNull().default('solicitado'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  rejectedReason: text('rejected_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAffiliateStatus: index('affiliate_withdrawals_affiliate_status_idx').on(t.affiliateId, t.status) }));

export type AffiliateWithdrawal = typeof affiliateWithdrawals.$inferSelect;
