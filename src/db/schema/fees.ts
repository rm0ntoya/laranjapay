import { pgTable, text, integer, uuid, timestamp, primaryKey } from 'drizzle-orm/pg-core';
import { users } from './users';

export const feeConfig = pgTable('fee_config', {
  id: text('id').primaryKey().default('global'),
  cashInPercentBps: integer('cash_in_percent_bps').notNull(),
  cashInFixedCents: integer('cash_in_fixed_cents').notNull(),
  cashOutPercentBps: integer('cash_out_percent_bps').notNull(),
  cashOutFixedCents: integer('cash_out_fixed_cents').notNull(),
  supplierCashInPercentBps: integer('supplier_cash_in_percent_bps').notNull().default(0),
  supplierCashInFixedCents: integer('supplier_cash_in_fixed_cents').notNull().default(0),
  supplierCashOutPercentBps: integer('supplier_cash_out_percent_bps').notNull().default(0),
  supplierCashOutFixedCents: integer('supplier_cash_out_fixed_cents').notNull().default(0),
  supplierSyncedAt: timestamp('supplier_synced_at', { withTimezone: true }),
  commissionReleaseDays: integer('commission_release_days').notNull().default(30),
  withdrawalMinCents: integer('withdrawal_min_cents').notNull().default(5000),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userFees = pgTable('user_fees', {
  userId: uuid('user_id').notNull().references(() => users.id),
  // carteira a que este override se aplica ('onlyup' | 'ggpix') — override por
  // usuário é por carteira desde a migration 0061; PK composta (user_id, wallet).
  wallet: text('wallet').notNull(),
  cashInPercentBps: integer('cash_in_percent_bps'),
  cashInFixedCents: integer('cash_in_fixed_cents'),
  cashOutPercentBps: integer('cash_out_percent_bps'),
  cashOutFixedCents: integer('cash_out_fixed_cents'),
  supplierCashInPercentBps: integer('supplier_cash_in_percent_bps'),
  supplierCashInFixedCents: integer('supplier_cash_in_fixed_cents'),
  supplierCashOutPercentBps: integer('supplier_cash_out_percent_bps'),
  supplierCashOutFixedCents: integer('supplier_cash_out_fixed_cents'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.wallet] }),
}));

export type FeeConfigRow = typeof feeConfig.$inferSelect;
export type UserFeesRow = typeof userFees.$inferSelect;
