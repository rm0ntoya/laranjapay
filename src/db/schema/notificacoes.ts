import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const notificacoes = pgTable('notificacoes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  tipo: text('tipo').notNull(),
  titulo: text('titulo').notNull(),
  mensagem: text('mensagem').notNull(),
  lida: boolean('lida').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('notificacoes_user_idx').on(t.userId, t.createdAt),
}));

export type Notificacao = typeof notificacoes.$inferSelect;
