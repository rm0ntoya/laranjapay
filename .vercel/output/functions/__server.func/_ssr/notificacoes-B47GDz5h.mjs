import { n as notificacoes } from "./notificacoes-DcfE2_HS.mjs";
import { NotFoundError } from "./errors-DCp6SoFk.mjs";
import { e as eq, v as desc, c as count, a as and } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
async function criarNotificacao(db, userId, input) {
  const [row] = await db.insert(notificacoes).values({ userId, tipo: input.tipo, titulo: input.titulo, mensagem: input.mensagem }).returning();
  return row;
}
async function listarNotificacoes(db, userId) {
  return db.select().from(notificacoes).where(eq(notificacoes.userId, userId)).orderBy(desc(notificacoes.createdAt));
}
async function contarNaoLidas(db, userId) {
  const [row] = await db.select({ total: count() }).from(notificacoes).where(and(eq(notificacoes.userId, userId), eq(notificacoes.lida, false)));
  return row.total;
}
async function marcarComoLida(db, userId, id) {
  const [row] = await db.update(notificacoes).set({ lida: true }).where(and(eq(notificacoes.id, id), eq(notificacoes.userId, userId))).returning();
  if (!row) throw new NotFoundError("notificação não encontrada");
  return row;
}
export {
  contarNaoLidas,
  criarNotificacao,
  listarNotificacoes,
  marcarComoLida
};
