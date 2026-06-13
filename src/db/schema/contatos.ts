import { pgTable, uuid, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { users } from './users';

export const contatos = pgTable('contatos', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  nome: text('nome').notNull(),
  pixKey: text('pix_key').notNull(),
  pixKeyType: text('pix_key_type').notNull(), // 'cpf' | 'cnpj' | 'email' | 'phone' | 'random'
  banco: text('banco'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userPixKeyUnique: unique('contatos_user_pix_key_unique').on(t.userId, t.pixKey),
}));

export type Contato = typeof contatos.$inferSelect;
