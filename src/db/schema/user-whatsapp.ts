// src/db/schema/user-whatsapp.ts
import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

/** Sessão de WhatsApp número próprio (BYON) por usuário. `sessionId` é o
 *  identificador usado no whatsapp-service (ex.: 'u-<userId>'). `status`
 *  segue o ciclo de vida do pareamento: pending -> connected -> disconnected. */
export const userWhatsappNumbers = pgTable('user_whatsapp_numbers', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().unique().references(() => users.id),
  sessionId: text('session_id').notNull().unique(),
  phoneDisplay: text('phone_display'),
  status: text('status').notNull().default('pending'),
  connectedAt: timestamp('connected_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Taxa adicional (bps + fixo) aplicada por cima do fee de cash-in normal,
 *  diferenciada por origem do número (plataforma vs. próprio). Linha única
 *  id='global'. */
export const whatsappFeeConfig = pgTable('whatsapp_fee_config', {
  id: text('id').primaryKey().default('global'),
  platformNumberPercentBps: integer('platform_number_percent_bps').notNull().default(0),
  platformNumberFixedCents: integer('platform_number_fixed_cents').notNull().default(0),
  ownNumberPercentBps: integer('own_number_percent_bps').notNull().default(0),
  ownNumberFixedCents: integer('own_number_fixed_cents').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type UserWhatsappNumber = typeof userWhatsappNumbers.$inferSelect;
export type WhatsappFeeConfig = typeof whatsappFeeConfig.$inferSelect;
