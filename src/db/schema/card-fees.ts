import { pgTable, text, integer, timestamp } from 'drizzle-orm/pg-core';

/** Config global de cartão (1 linha, id='global'). Margem é aplicada sobre o custo de cada
 *  faixa para gerar o valor cobrado do vendedor. hold_days = dias que o saldo fica pendente
 *  após o RECEIVED da Asaas antes de virar saldo disponível. */
export const cardSettings = pgTable('card_settings', {
  id: text('id').primaryKey().default('global'),
  marginPercentBps: integer('margin_percent_bps').notNull().default(0),
  marginFixedCents: integer('margin_fixed_cents').notNull().default(0),
  holdDays: integer('hold_days').notNull().default(2),
  minAmountCents: integer('min_amount_cents').notNull().default(500),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Faixas de parcela. cost_* = nosso custo na Asaas; charged_* = cobrado do vendedor
 *  (cost + margem, recalculado ao salvar). Lookup por installmentCount em [min,max]. */
export const cardFeeTiers = pgTable('card_fee_tiers', {
  id: text('id').primaryKey(), // 'a_vista' | 'p2_6' | 'p7_12' | 'p13_21'
  minInstallments: integer('min_installments').notNull(),
  maxInstallments: integer('max_installments').notNull(),
  costPercentBps: integer('cost_percent_bps').notNull(),
  costFixedCents: integer('cost_fixed_cents').notNull(),
  chargedPercentBps: integer('charged_percent_bps').notNull(),
  chargedFixedCents: integer('charged_fixed_cents').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type CardSettingsRow = typeof cardSettings.$inferSelect;
export type CardFeeTierRow = typeof cardFeeTiers.$inferSelect;
