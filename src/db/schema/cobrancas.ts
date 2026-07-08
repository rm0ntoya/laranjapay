import { pgTable, uuid, bigint, text, timestamp, boolean, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { transacoes } from './transacoes';
import { apiApps } from './api-apps';

export const cobrancaStatus = pgEnum('cobranca_status', ['pending', 'paid', 'expired']);

export const cobrancas = pgTable('cobrancas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  // valor que o pagador paga (centavos)
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(),
  // taxa travada no momento da criação (fee-engine)
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),
  // preview do crédito líquido (valorBaseCents - taxaCents), travado junto
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),
  custoGatewayCents: bigint('custo_gateway_cents', { mode: 'number' }).notNull().default(0),
  descricao: text('descricao'),
  providerRef: text('provider_ref'),
  provider: text('provider').notNull().default('onlyup'),
  // payload copia-e-cola (EMV) retornado pelo gateway
  qrCode: text('qr_code'),
  status: cobrancaStatus('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  paymentLinkId: uuid('payment_link_id'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  externalId: text('external_id'),
  apiAppId: uuid('api_app_id').references(() => apiApps.id),
  // webhook opcional enviado junto na criação via API — sobrepõe o webhook_url
  // cadastrado no app pra ESTA cobrança específica. null = usa o padrão do app.
  webhookUrl: text('webhook_url'),
  flowExecutionId: uuid('flow_execution_id'),
  // "Cobrar por Email": destinatário + customização de marca do merchant + timestamp de envio.
  recipientEmail: text('recipient_email'),
  primaryColor: text('primary_color'),
  accentColor: text('accent_color'),
  emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
  // "Cobrar por WhatsApp": destinatário (telefone, digits-only, prefixado com 55) + timestamp de envio.
  recipientPhone: text('recipient_phone'),
  whatsappSentAt: timestamp('whatsapp_sent_at', { withTimezone: true }),
  // Opt-out de lembretes automáticos por cobrança — quando false, `findDueReminders`
  // nunca considera esta cobrança, mesmo com config de lembrete habilitada pro usuário.
  remindersEnabled: boolean('reminders_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('cobrancas_user_idx').on(t.userId, t.createdAt),
  extIdIdx: index('cobrancas_ext_id_idx').on(t.apiAppId, t.externalId),
}));

export type Cobranca = typeof cobrancas.$inferSelect;
