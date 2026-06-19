import { a as apiApps, u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { c as contas } from "./contas-DDIxwOxx.mjs";
import { p as pgTable, t as timestamp, u as uuid, h as text, o as bigint, m as pgEnum, n as index } from "../_libs/drizzle-orm.mjs";
const direcao = pgEnum("direcao", ["cash_in", "cash_out"]);
const txEstado = pgEnum("tx_estado", [
  "pending_payment",
  "processing",
  "confirmed",
  "completed",
  "failed",
  "rejected",
  "expired"
]);
const ledgerCategoria = pgEnum("ledger_categoria", ["bruto", "taxa", "estorno"]);
const transacoes = pgTable("transacoes", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  direcao: direcao("direcao").notNull(),
  estado: txEstado("estado").notNull(),
  valorBaseCents: bigint("valor_base_cents", { mode: "number" }).notNull(),
  taxaCents: bigint("taxa_cents", { mode: "number" }).notNull(),
  custoBspayCents: bigint("custo_bspay_cents", { mode: "number" }).notNull().default(0),
  liquidoCents: bigint("liquido_cents", { mode: "number" }).notNull(),
  contraparte: text("contraparte"),
  bspayRef: text("bspay_ref"),
  // idempotency key determinística por intenção do cliente (cash-out) ou cobrança (cash-in)
  idempotencyKey: text("idempotency_key").notNull().unique(),
  externalId: text("external_id"),
  apiAppId: uuid("api_app_id").references(() => apiApps.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byUser: index("tx_user_idx").on(t.userId, t.createdAt),
  extIdIdx: index("transacoes_ext_id_idx").on(t.apiAppId, t.externalId)
}));
const ledgerEntries = pgTable("ledger_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  contaId: uuid("conta_id").notNull().references(() => contas.id),
  transacaoId: uuid("transacao_id").notNull().references(() => transacoes.id),
  categoria: ledgerCategoria("categoria").notNull(),
  // valor assinado em centavos: positivo credita, negativo debita.
  valorCents: bigint("valor_cents", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byConta: index("ledger_conta_idx").on(t.contaId),
  byTx: index("ledger_tx_idx").on(t.transacaoId)
}));
const webhookEventos = pgTable("webhook_eventos", {
  providerEventId: text("provider_event_id").primaryKey(),
  transacaoId: uuid("transacao_id").references(() => transacoes.id),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow()
});
export {
  txEstado as a,
  ledgerCategoria as b,
  direcao as d,
  ledgerEntries as l,
  transacoes as t,
  webhookEventos as w
};
