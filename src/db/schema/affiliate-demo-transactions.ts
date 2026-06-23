import { pgTable, uuid, bigint, text, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { affiliates } from './affiliates';

export const demoTransactionType = pgEnum('demo_transaction_type', ['entrada', 'saida']);

/**
 * Lançamentos do "extrato demo" — puramente cosmético, nunca toca `transacoes`/ledger
 * real. Existe só para o afiliado popular a própria tela com histórico de exemplo
 * (gravação de vídeo/material de divulgação), nunca afeta saldo real nem é elegível
 * para saque real.
 */
export const affiliateDemoTransactions = pgTable('affiliate_demo_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  type: demoTransactionType('type').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('affiliate_demo_transactions_affiliate_idx').on(t.affiliateId) }));

export type AffiliateDemoTransaction = typeof affiliateDemoTransactions.$inferSelect;
