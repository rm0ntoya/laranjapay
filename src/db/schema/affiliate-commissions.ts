import { pgTable, uuid, integer, bigint, timestamp, pgEnum, text, index } from 'drizzle-orm/pg-core';
import { affiliates } from './affiliates';
import { users } from './users';
import { transacoes } from './transacoes';
import { affiliateWithdrawals } from './affiliate-withdrawals';

export const commissionStatus = pgEnum('commission_status', ['pendente','disponivel','paga','cancelada','bloqueada','em_analise']);

export const affiliateCommissions = pgTable('affiliate_commissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  referredUserId: uuid('referred_user_id').notNull().references(() => users.id),
  transactionId: uuid('transaction_id').notNull().references(() => transacoes.id).unique(),
  transactionAmountCents: bigint('transaction_amount_cents', { mode: 'number' }).notNull(),
  clientFeeCents: bigint('client_fee_cents', { mode: 'number' }).notNull(),
  supplierCostCents: bigint('supplier_cost_cents', { mode: 'number' }).notNull(),
  platformMarginCents: bigint('platform_margin_cents', { mode: 'number' }).notNull(),
  commissionRateBps: integer('commission_rate_bps').notNull(),
  commissionCents: bigint('commission_cents', { mode: 'number' }).notNull(),
  status: commissionStatus('status').notNull().default('pendente'),
  availableAt: timestamp('available_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  cancelReason: text('cancel_reason'),
  withdrawalId: uuid('withdrawal_id').references(() => affiliateWithdrawals.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('aff_comm_aff_idx').on(t.affiliateId, t.status), byUser: index('aff_comm_user_idx').on(t.referredUserId) }));

export type AffiliateCommission = typeof affiliateCommissions.$inferSelect;
