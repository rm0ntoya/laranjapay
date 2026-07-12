import { pgTable, uuid, bigint, text, timestamp, pgEnum, index, boolean } from 'drizzle-orm/pg-core';
import { users } from './users';
import { contas } from './contas';
import { apiApps } from './api-apps';

export const direcao = pgEnum('direcao', ['cash_in', 'cash_out']);
export const txEstado = pgEnum('tx_estado', [
  'pending_payment', 'processing', 'confirmed', 'completed', 'failed', 'rejected', 'expired',
]);
export const ledgerCategoria = pgEnum('ledger_categoria', ['bruto', 'taxa', 'estorno']);

export const transacoes = pgTable('transacoes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  direcao: direcao('direcao').notNull(),
  estado: txEstado('estado').notNull(),
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(),
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),
  custoGatewayCents: bigint('custo_gateway_cents', { mode: 'number' }).notNull().default(0),
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),
  contraparte: text('contraparte'),
  providerRef: text('provider_ref'),
  provider: text('provider').notNull().default('onlyup'),
  // idempotency key determinística por intenção do cliente (cash-out) ou cobrança (cash-in)
  idempotencyKey: text('idempotency_key').notNull().unique(),
  externalId: text('external_id'),
  apiAppId: uuid('api_app_id').references(() => apiApps.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  estornada: boolean('estornada').notNull().default(false),
  estornadaEm: timestamp('estornada_em', { withTimezone: true }),
  // Destino do cash-out (persistido pra permitir "Tentar novamente" no admin).
  // Linhas antigas têm null — sem dados, sem retry.
  pixKey: text('pix_key'),
  pixKeyType: text('pix_key_type'),
  recipientDocument: text('recipient_document'),
  // Transação original quando esta é uma retentativa disparada pelo admin.
  retryOf: uuid('retry_of'),
}, (t) => ({
  byUser: index('tx_user_idx').on(t.userId, t.createdAt),
  extIdIdx: index('transacoes_ext_id_idx').on(t.apiAppId, t.externalId),
}));

export const ledgerEntries = pgTable('ledger_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  contaId: uuid('conta_id').notNull().references(() => contas.id),
  transacaoId: uuid('transacao_id').notNull().references(() => transacoes.id),
  categoria: ledgerCategoria('categoria').notNull(),
  // valor assinado em centavos: positivo credita, negativo debita.
  valorCents: bigint('valor_cents', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byConta: index('ledger_conta_idx').on(t.contaId),
  byTx: index('ledger_tx_idx').on(t.transacaoId),
}));

// dedupe de eventos de webhook do PSP (idempotência — spec §10.1)
export const webhookEventos = pgTable('webhook_eventos', {
  providerEventId: text('provider_event_id').primaryKey(),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Transacao = typeof transacoes.$inferSelect;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
