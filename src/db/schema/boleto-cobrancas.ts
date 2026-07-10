import { pgTable, uuid, bigint, text, boolean, date, numeric, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { transacoes } from './transacoes';

export const boletoCobrancas = pgTable('boleto_cobrancas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),

  payerName: text('payer_name').notNull(),
  payerCpfCnpj: text('payer_cpf_cnpj').notNull(),
  payerEmail: text('payer_email'),
  payerPhone: text('payer_phone'),

  valorCents: bigint('valor_cents', { mode: 'number' }).notNull(),
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),
  custoGatewayCents: bigint('custo_gateway_cents', { mode: 'number' }).notNull().default(0),
  descricao: text('descricao'),

  dueDate: date('due_date').notNull(),
  discountValue: numeric('discount_value'),
  discountType: text('discount_type'),                 // 'FIXED' | 'PERCENTAGE'
  discountDueDateLimitDays: bigint('discount_due_date_limit_days', { mode: 'number' }),
  interestPercent: numeric('interest_percent'),
  fineValue: numeric('fine_value'),
  fineType: text('fine_type'),                          // 'FIXED' | 'PERCENTAGE'

  status: text('status').notNull().default('pending'), // 'pending' | 'paid' | 'canceled'

  asaasPaymentId: text('asaas_payment_id'),
  bankSlipUrl: text('bank_slip_url'),
  identificationField: text('identification_field'),
  invoiceUrl: text('invoice_url'),

  hasDelivery: boolean('has_delivery').notNull().default(false),
  deliveryContent: text('delivery_content'),
  deliveryEmailSubject: text('delivery_email_subject'),
  deliveryEmailBody: text('delivery_email_body'),
  deliverySentAt: timestamp('delivery_sent_at', { withTimezone: true }),

  sendEmailOnCreate: boolean('send_email_on_create').notNull().default(false),
  emailSentAt: timestamp('email_sent_at', { withTimezone: true }),

  reminderBeforeSentAt: timestamp('reminder_before_sent_at', { withTimezone: true }),
  reminderDueSentAt: timestamp('reminder_due_sent_at', { withTimezone: true }),
  reminderOverdueSentAt: timestamp('reminder_overdue_sent_at', { withTimezone: true }),

  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  canceledAt: timestamp('canceled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('boleto_cobrancas_user_idx').on(t.userId, t.createdAt),
  byDue: index('boleto_cobrancas_due_idx').on(t.status, t.dueDate),
  byAsaasId: index('boleto_cobrancas_asaas_id_idx').on(t.asaasPaymentId),
}));

export type BoletoCobranca = typeof boletoCobrancas.$inferSelect;
