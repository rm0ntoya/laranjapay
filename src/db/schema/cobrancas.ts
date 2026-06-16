import { pgTable, uuid, bigint, text, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { transacoes } from './transacoes';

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
  custoBspayCents: bigint('custo_bspay_cents', { mode: 'number' }).notNull().default(0),
  descricao: text('descricao'),
  bspayRef: text('bspay_ref'),
  // payload copia-e-cola (EMV) retornado pela bspay
  qrCode: text('qr_code'),
  status: cobrancaStatus('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  paymentLinkId: uuid('payment_link_id'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('cobrancas_user_idx').on(t.userId, t.createdAt),
}));

export type Cobranca = typeof cobrancas.$inferSelect;
