import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq, g as gte, f as lte, z as ilike, a as and, v as desc, s as sql } from "../_libs/drizzle-orm.mjs";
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
const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function listarTransacoes(db, userId, filtros = {}) {
  const limit = filtros.limit ?? LIMITE_PADRAO;
  const offset = filtros.offset ?? 0;
  if (!Number.isInteger(limit) || limit <= 0 || limit > LIMITE_MAXIMO || !Number.isInteger(offset) || offset < 0) {
    throw new DomainError("paginação inválida", "INVALID_PAGINATION");
  }
  let de;
  let ate;
  if (filtros.de !== void 0) {
    de = /* @__PURE__ */ new Date(`${filtros.de}T00:00:00.000Z`);
    if (isNaN(de.getTime())) throw new DomainError("data inicial inválida", "INVALID_PERIOD");
  }
  if (filtros.ate !== void 0) {
    ate = /* @__PURE__ */ new Date(`${filtros.ate}T23:59:59.999Z`);
    if (isNaN(ate.getTime())) throw new DomainError("data final inválida", "INVALID_PERIOD");
  }
  if (de && ate && de > ate) throw new DomainError("período inválido: data final antes da inicial", "INVALID_PERIOD");
  const condicoes = [eq(transacoes.userId, userId)];
  if (filtros.direcao) condicoes.push(eq(transacoes.direcao, filtros.direcao));
  if (filtros.estado) condicoes.push(eq(transacoes.estado, filtros.estado));
  if (de) condicoes.push(gte(transacoes.createdAt, de));
  if (ate) condicoes.push(lte(transacoes.createdAt, ate));
  if (filtros.busca) condicoes.push(ilike(transacoes.contraparte, `%${filtros.busca}%`));
  const where = and(...condicoes);
  const [items, totalResult] = await Promise.all([
    db.select().from(transacoes).where(where).orderBy(desc(transacoes.createdAt)).limit(limit).offset(offset),
    db.select({ total: sql`count(*)`.mapWith(Number) }).from(transacoes).where(where)
  ]);
  const total = totalResult[0]?.total ?? 0;
  return { items, total, hasMore: offset + items.length < total };
}
async function obterTransacao(db, userId, id) {
  if (!UUID_RE.test(id)) return null;
  const [tx] = await db.select().from(transacoes).where(and(eq(transacoes.userId, userId), eq(transacoes.id, id)));
  return tx ?? null;
}
export {
  listarTransacoes,
  obterTransacao
};
