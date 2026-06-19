import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { e as eq, g as gte, f as lte, a as and, c as count, v as desc } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./contas-DDIxwOxx.mjs";
function estadoToApiStatus(estado) {
  const map = {
    pending_payment: "pending",
    processing: "pending",
    confirmed: "confirmed",
    completed: "confirmed",
    failed: "failed",
    rejected: "failed",
    expired: "cancelled"
  };
  return map[estado] ?? estado;
}
async function listApiTransactions(db, input) {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 50));
  const offset = (page - 1) * pageSize;
  const conditions = [eq(transacoes.userId, input.userId)];
  if (input.type === "cashin") conditions.push(eq(transacoes.direcao, "cash_in"));
  if (input.type === "cashout") conditions.push(eq(transacoes.direcao, "cash_out"));
  if (input.fromDate) conditions.push(gte(transacoes.createdAt, new Date(input.fromDate)));
  if (input.toDate) conditions.push(lte(transacoes.createdAt, /* @__PURE__ */ new Date(input.toDate + "T23:59:59Z")));
  if (input.transactionId) conditions.push(eq(transacoes.id, input.transactionId));
  if (input.externalId) conditions.push(eq(transacoes.externalId, input.externalId));
  const where = and(...conditions);
  const [{ total }] = await db.select({ total: count() }).from(transacoes).where(where);
  const rows = await db.select().from(transacoes).where(where).orderBy(desc(transacoes.createdAt)).limit(pageSize).offset(offset);
  const items = rows.map((tx) => ({
    transaction_id: tx.id,
    external_id: tx.externalId,
    amount: tx.valorBaseCents / 100,
    fee_amount: tx.taxaCents / 100,
    status: estadoToApiStatus(tx.estado),
    type: tx.direcao === "cash_in" ? "cashin" : "cashout",
    currency: "BRL",
    created_at: tx.createdAt.toISOString()
  })).filter((tx) => !input.status || tx.status === input.status);
  const totalPages = Math.ceil(total / pageSize);
  return {
    data: items,
    pagination: {
      page,
      page_size: pageSize,
      count: items.length,
      total,
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1
    }
  };
}
export {
  listApiTransactions
};
