// src/db/schema/cobranca-reminders.ts
import { pgTable, uuid, text, integer, boolean, timestamp, pgEnum, unique, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { cobrancas } from './cobrancas';

export const chargeMessageChannel = pgEnum('charge_message_channel', ['email', 'whatsapp']);
export const chargeMessageKind = pgEnum('charge_message_kind', ['reminder', 'thank_you']);

/** Configuração de lembrete/agradecimento por merchant, por canal.
 *  `stepNumber` é 1/2/3 pra `kind='reminder'` e `0` pra `kind='thank_you'` (só existe
 *  uma msg de agradecimento por canal — usar 0 em vez de NULL evita o footgun de
 *  NULL nunca ser igual a NULL numa unique constraint). */
export const chargeMessageConfigs = pgTable('charge_message_configs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  channel: chargeMessageChannel('channel').notNull(),
  kind: chargeMessageKind('kind').notNull(),
  // 1|2|3 pra reminder; 0 pra thank_you (nunca null — ver comentário acima).
  stepNumber: integer('step_number').notNull().default(0),
  // obrigatório/positivo pra reminder; irrelevante (null) pra thank_you.
  delayMinutes: integer('delay_minutes'),
  messageTemplate: text('message_template').notNull(),
  discountPercent: integer('discount_percent'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqStep: unique('charge_message_configs_user_channel_kind_step_unique').on(
    t.userId, t.channel, t.kind, t.stepNumber,
  ),
}));

/** Registro de envio, pra idempotência ("já mandei esse step?") e pra achar o
 *  próximo step devido. `stepNumber` casa com `chargeMessageConfigs.stepNumber`
 *  (0 = agradecimento). `discountCobrancaId` aponta pra nova cobranca gerada com
 *  desconto, se esse step teve desconto — assim o próximo step sabe que a cobrança
 *  "viva" mudou. */
export const cobrancaRemindersSent = pgTable('cobranca_reminders_sent', {
  id: uuid('id').defaultRandom().primaryKey(),
  cobrancaId: uuid('cobranca_id').notNull().references(() => cobrancas.id),
  channel: chargeMessageChannel('channel').notNull(),
  stepNumber: integer('step_number').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  discountCobrancaId: uuid('discount_cobranca_id').references(() => cobrancas.id),
}, (t) => ({
  uniqSend: unique('cobranca_reminders_sent_cobranca_channel_step_unique').on(
    t.cobrancaId, t.channel, t.stepNumber,
  ),
}));

/** Log de disparos (observabilidade): registra cada tentativa de envio de
 *  lembrete/agradecimento, com sucesso ou falha + mensagem de erro. Diferente de
 *  `cobrancaRemindersSent` (idempotência, só sucesso), aqui entra tudo. */
export const reminderSendLog = pgTable('reminder_send_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  cobrancaId: uuid('cobranca_id').notNull().references(() => cobrancas.id),
  channel: chargeMessageChannel('channel').notNull(),
  kind: chargeMessageKind('kind').notNull(),
  stepNumber: integer('step_number').notNull(),
  success: boolean('success').notNull(),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdx: index('reminder_send_log_user_idx').on(t.userId, t.createdAt),
}));

export type ChargeMessageConfig = typeof chargeMessageConfigs.$inferSelect;
export type CobrancaReminderSent = typeof cobrancaRemindersSent.$inferSelect;
export type ReminderSendLog = typeof reminderSendLog.$inferSelect;
