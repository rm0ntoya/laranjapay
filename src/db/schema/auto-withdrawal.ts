import { pgTable, uuid, text, bigint, boolean, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

// Regra de saque automático: quando o saldo disponível >= threshold, varre o saldo
// pra uma chave PIX cadastrada. Uma regra por usuário.
export const autoWithdrawalConfig = pgTable('auto_withdrawal_config', {
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  enabled: boolean('enabled').notNull().default(false),
  thresholdCents: bigint('threshold_cents', { mode: 'number' }).notNull(),
  pixKey: text('pix_key').notNull(),
  pixKeyType: text('pix_key_type').notNull(),       // cpf|cnpj|email|phone|random
  recipientName: text('recipient_name').notNull(),
  recipientDocument: text('recipient_document'),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type AutoWithdrawalConfig = typeof autoWithdrawalConfig.$inferSelect;
