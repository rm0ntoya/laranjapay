import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

// Token single-use enviado por email pra conta criada via API de parceiro
// definir senha e completar o cadastro. Hash SHA-256 do token, nunca o token.
export const accountSetupTokens = pgTable('account_setup_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('account_setup_tokens_user_idx').on(t.userId),
}));

export type AccountSetupToken = typeof accountSetupTokens.$inferSelect;
