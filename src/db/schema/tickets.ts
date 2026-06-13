import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const tickets = pgTable('tickets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  assunto: text('assunto').notNull(),
  descricao: text('descricao').notNull(),
  status: text('status').notNull().default('aberto'), // 'aberto' | 'em_andamento' | 'resolvido'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Ticket = typeof tickets.$inferSelect;
