import { pgTable, uuid, text, bigint, integer, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';

// Ciclo de vida (espelha eventos Asaas):
// pending → confirmed (PAYMENT_CONFIRMED: comprador pagou, entrega libera)
//         → received  (PAYMENT_RECEIVED: dinheiro liquidou na Asaas, saldo credita)
//         → refused   (recusa síncrona na criação — linha mantida pra auditoria/velocity)
//         → refunded  (PAYMENT_REFUNDED)
//         → chargeback (PAYMENT_CHARGEBACK_REQUESTED — crédito estornado se já houve)
export const cardCobrancaStatus = pgEnum('card_cobranca_status', [
  'pending', 'confirmed', 'received', 'refused', 'refunded', 'chargeback',
]);

export const cardCobrancas = pgTable('card_cobrancas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  valorCents: bigint('valor_cents', { mode: 'number' }).notNull(),
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),
  custoGatewayCents: bigint('custo_gateway_cents', { mode: 'number' }).notNull().default(0),
  descricao: text('descricao'),
  installmentCount: integer('installment_count').notNull().default(1),
  status: cardCobrancaStatus('status').notNull().default('pending'),
  // PCI: SÓ metadados não-sensíveis do cartão. PAN/CVV jamais.
  cardBrand: text('card_brand'),
  cardLast4: text('card_last4'),
  asaasPaymentId: text('asaas_payment_id'),
  payerName: text('payer_name').notNull(),
  payerCpfCnpj: text('payer_cpf_cnpj').notNull(),
  payerEmail: text('payer_email'),
  refusedReason: text('refused_reason'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  receivedAt: timestamp('received_at', { withTimezone: true }),
  availableAt: timestamp('available_at', { withTimezone: true }),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('card_cobrancas_user_idx').on(t.userId, t.createdAt),
  byAsaasId: index('card_cobrancas_asaas_id_idx').on(t.asaasPaymentId),
}));

export type CardCobranca = typeof cardCobrancas.$inferSelect;
