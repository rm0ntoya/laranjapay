import { l as loginEvents } from "./login-events-n3_FXNMM.mjs";
import { s as sql, a as and, e as eq, v as desc } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
async function recordLoginEvent(db, input) {
  await db.insert(loginEvents).values({
    userId: input.userId ?? null,
    identifier: input.identifier ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    success: input.success
  });
}
async function listarLogins(db, userId, limit = 50) {
  const rows = await db.select({
    ip: loginEvents.ip,
    userAgent: loginEvents.userAgent,
    success: loginEvents.success,
    createdAt: loginEvents.createdAt
  }).from(loginEvents).where(eq(loginEvents.userId, userId)).orderBy(desc(loginEvents.createdAt)).limit(limit);
  return rows;
}
async function listarDispositivos(db, userId) {
  const rows = await db.select({
    userAgent: loginEvents.userAgent,
    acessos: sql`count(*)`,
    primeiroAcesso: sql`min(${loginEvents.createdAt})`,
    ultimoAcesso: sql`max(${loginEvents.createdAt})`,
    ips: sql`array_agg(distinct ${loginEvents.ip})`
  }).from(loginEvents).where(and(eq(loginEvents.userId, userId), eq(loginEvents.success, true))).groupBy(loginEvents.userAgent);
  return rows.map((r) => ({
    userAgent: r.userAgent ?? "desconhecido",
    acessos: Number(r.acessos),
    primeiroAcesso: r.primeiroAcesso,
    ultimoAcesso: r.ultimoAcesso,
    ips: (r.ips ?? []).filter((x) => !!x)
  }));
}
export {
  listarDispositivos,
  listarLogins,
  recordLoginEvent
};
