import { pgTable, uuid, bigint, text, integer, timestamp, pgEnum, index, unique, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const cryptoDirecao = pgEnum('crypto_direcao', ['deposit', 'withdraw', 'convert_in', 'convert_out']);
export const cryptoEstado = pgEnum('crypto_estado', ['pending', 'confirming', 'completed', 'failed', 'expired']);
export const cryptoLedgerCategoria = pgEnum('crypto_ledger_categoria', ['bruto', 'taxa', 'conversao', 'estorno']);

export const cryptoWallets = pgTable('crypto_wallets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  asset: text('asset').notNull(),
  network: text('network').notNull(),
  // NOTE: mode:'number' used for drizzle-kit compat (kit@0.31.10 cannot serialize BigInt defaults).
  // Crypto amounts are stored as integer base units in a bigint column; values stay within
  // MAX_SAFE_INTEGER for the assets we support, consistent with the rest of this codebase.
  saldoBaseUnits: bigint('saldo_base_units', { mode: 'number' }).notNull().default(0),
  saldoPendingBaseUnits: bigint('saldo_pending_base_units', { mode: 'number' }).notNull().default(0),
  depositAddress: text('deposit_address'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uq: unique('crypto_wallet_user_asset_network').on(t.userId, t.asset, t.network),
  saldoNonNeg: check('crypto_saldo_non_negative', sql`${t.saldoBaseUnits} >= 0`),
  pendingNonNeg: check('crypto_pending_non_negative', sql`${t.saldoPendingBaseUnits} >= 0`),
}));

export const cryptoTransactions = pgTable('crypto_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletId: uuid('wallet_id').notNull().references(() => cryptoWallets.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  direcao: cryptoDirecao('direcao').notNull(),
  estado: cryptoEstado('estado').notNull(),
  amountBaseUnits: bigint('amount_base_units', { mode: 'number' }).notNull(),
  feeBaseUnits: bigint('fee_base_units', { mode: 'number' }).notNull().default(0),
  custoBspayBaseUnits: bigint('custo_bspay_base_units', { mode: 'number' }).notNull().default(0),
  asset: text('asset').notNull(),
  network: text('network').notNull(),
  address: text('address'),
  txHash: text('tx_hash'),
  bspayRef: text('bspay_ref'),
  externalId: text('external_id'),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  confirmations: integer('confirmations').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('crypto_tx_user_idx').on(t.userId, t.createdAt),
  byWallet: index('crypto_tx_wallet_idx').on(t.walletId),
}));

export const cryptoLedgerEntries = pgTable('crypto_ledger_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  walletId: uuid('wallet_id').notNull().references(() => cryptoWallets.id),
  cryptoTransacaoId: uuid('crypto_transacao_id').notNull().references(() => cryptoTransactions.id),
  categoria: cryptoLedgerCategoria('categoria').notNull(),
  valorBaseUnits: bigint('valor_base_units', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byWallet: index('crypto_ledger_wallet_idx').on(t.walletId),
  byTx: index('crypto_ledger_tx_idx').on(t.cryptoTransacaoId),
}));

export type CryptoWallet = typeof cryptoWallets.$inferSelect;
export type CryptoTransaction = typeof cryptoTransactions.$inferSelect;
export type CryptoLedgerEntry = typeof cryptoLedgerEntries.$inferSelect;
