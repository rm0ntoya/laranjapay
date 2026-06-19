import { t as tickets } from "./tickets-BI66Bh2a.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq, v as desc } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
async function listarTickets(db, userId) {
  return db.select().from(tickets).where(eq(tickets.userId, userId)).orderBy(desc(tickets.createdAt));
}
async function criarTicket(db, userId, input) {
  const assunto = input.assunto.trim();
  const descricao = input.descricao.trim();
  if (!assunto) throw new DomainError("assunto é obrigatório", "INVALID_ASSUNTO");
  if (!descricao) throw new DomainError("descrição é obrigatória", "INVALID_DESCRICAO");
  const [row] = await db.insert(tickets).values({ userId, assunto, descricao }).returning();
  return row;
}
export {
  criarTicket,
  listarTickets
};
