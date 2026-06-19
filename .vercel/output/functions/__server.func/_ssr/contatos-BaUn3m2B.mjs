import { c as contatos } from "./contatos-BEzs5q0h.mjs";
import { DomainError, NotFoundError } from "./errors-DCp6SoFk.mjs";
import { e as eq, a as and } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const PIX_KEY_TYPES = /* @__PURE__ */ new Set(["cpf", "cnpj", "email", "phone", "random"]);
async function listarContatos(db, userId) {
  return db.select().from(contatos).where(eq(contatos.userId, userId)).orderBy(contatos.nome);
}
async function salvarContato(db, userId, input) {
  const nome = input.nome.trim();
  const pixKey = input.pixKey.trim();
  if (!nome) throw new DomainError("nome é obrigatório", "INVALID_NOME");
  if (!pixKey) throw new DomainError("chave PIX é obrigatória", "INVALID_PIX_KEY");
  if (!PIX_KEY_TYPES.has(input.pixKeyType)) throw new DomainError("tipo de chave PIX inválido", "INVALID_PIX_KEY_TYPE");
  const [row] = await db.insert(contatos).values({ userId, nome, pixKey, pixKeyType: input.pixKeyType, banco: input.banco }).onConflictDoUpdate({
    target: [contatos.userId, contatos.pixKey],
    set: { nome, pixKeyType: input.pixKeyType, banco: input.banco }
  }).returning();
  return row;
}
async function excluirContato(db, userId, id) {
  const [row] = await db.delete(contatos).where(and(eq(contatos.id, id), eq(contatos.userId, userId))).returning({ id: contatos.id });
  if (!row) throw new NotFoundError("contato não encontrado");
}
export {
  excluirContato,
  listarContatos,
  salvarContato
};
