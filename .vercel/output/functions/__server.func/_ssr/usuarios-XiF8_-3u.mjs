import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { c as contas } from "./contas-DDIxwOxx.mjs";
import { k as kycSessions } from "./kyc-B4OyuALy.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { listarDispositivos, listarLogins } from "./login-events-DWaPEwUn.mjs";
import { listarTransacoes } from "./extrato-D841gzg6.mjs";
import { y as or, e as eq, z as ilike, a as and, v as desc, s as sql } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./login-events-n3_FXNMM.mjs";
import "./transacoes-4n2rYAxz.mjs";
async function listarUsuarios(db, args) {
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
  const offset = Math.max(args.offset ?? 0, 0);
  const conds = [];
  if (args.q) {
    const like = `%${args.q}%`;
    conds.push(or(ilike(users.email, like), ilike(users.username, like), ilike(users.fullName, like), eq(users.cpf, args.q.replace(/\D/g, ""))));
  }
  if (args.status) conds.push(eq(users.status, args.status));
  if (args.kyc) conds.push(eq(users.kycStatus, args.kyc));
  const where = conds.length ? and(...conds) : void 0;
  const items = await db.select({
    id: users.id,
    fullName: users.fullName,
    email: users.email,
    username: users.username,
    cpf: users.cpf,
    status: users.status,
    kycStatus: users.kycStatus,
    saldoDisponivelCents: contas.saldoDisponivelCents,
    createdAt: users.createdAt
  }).from(users).leftJoin(contas, eq(contas.userId, users.id)).where(where).orderBy(desc(users.createdAt)).limit(limit).offset(offset);
  const [{ total }] = await db.select({ total: sql`count(*)` }).from(users).where(where);
  return { items: items.map((i) => ({ ...i, saldoDisponivelCents: Number(i.saldoDisponivelCents ?? 0) })), total: Number(total) };
}
async function detalheUsuario(db, userId) {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return null;
  const [c] = await db.select().from(contas).where(eq(contas.userId, userId));
  const [k] = await db.select().from(kycSessions).where(eq(kycSessions.userId, userId));
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    username: u.username,
    cpf: u.cpf,
    status: u.status,
    kycStatus: u.kycStatus,
    createdAt: u.createdAt,
    saldoDisponivelCents: Number(c?.saldoDisponivelCents ?? 0),
    saldoALiberarCents: Number(c?.saldoALiberarCents ?? 0),
    dailyLimitCents: Number(c?.dailyLimitCents ?? 0),
    kyc: k ? { status: k.diditStatus, updatedAt: k.updatedAt } : null
  };
}
async function suspenderUsuario(db, userId) {
  await db.update(users).set({ status: "suspended" }).where(eq(users.id, userId));
}
async function reativarUsuario(db, userId) {
  await db.update(users).set({ status: "active" }).where(eq(users.id, userId));
}
async function ajustarLimiteDiario(db, userId, cents) {
  if (!Number.isInteger(cents) || cents < 0) throw new DomainError("limite inválido", "INVALID_LIMIT");
  await db.update(contas).set({ dailyLimitCents: cents, updatedAt: /* @__PURE__ */ new Date() }).where(eq(contas.userId, userId));
}
async function revisarKyc(db, userId, decisao) {
  await db.update(users).set({ kycStatus: decisao }).where(eq(users.id, userId));
}
async function montarDossie(db, userId) {
  const cadastro = await detalheUsuario(db, userId);
  if (!cadastro) return null;
  const [dispositivos, logins, tx] = await Promise.all([
    listarDispositivos(db, userId),
    listarLogins(db, userId, 100),
    listarTransacoes(db, userId, { limit: 100, offset: 0 })
  ]);
  return { cadastro, dispositivos, logins, transacoes: tx.items, geradoEm: (/* @__PURE__ */ new Date()).toISOString() };
}
export {
  ajustarLimiteDiario,
  detalheUsuario,
  listarUsuarios,
  montarDossie,
  reativarUsuario,
  revisarKyc,
  suspenderUsuario
};
