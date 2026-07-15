import { pgTable, uuid, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './users';

// Chaves PIX cadastradas pelo usuário pra saque manual. Um usuário pode ter várias
// (diferente da config de saque automático, que é uma regra única por usuário).
export const withdrawalPixKeys = pgTable('withdrawal_pix_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  label: text('label'),                              // apelido opcional, ex: "Minha conta Nubank"
  pixKey: text('pix_key').notNull(),
  pixKeyType: text('pix_key_type').notNull(),         // cpf|cnpj|email|phone|random
  recipientName: text('recipient_name').notNull(),
  recipientDocument: text('recipient_document'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uq: uniqueIndex('withdrawal_pix_keys_user_key_uq').on(t.userId, t.pixKey),
}));

export type WithdrawalPixKey = typeof withdrawalPixKeys.$inferSelect;
