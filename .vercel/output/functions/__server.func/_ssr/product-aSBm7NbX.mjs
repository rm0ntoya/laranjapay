import { p as products } from "./products-Cicf4h9Z.mjs";
import { DomainError, NotFoundError } from "./errors-DCp6SoFk.mjs";
import { a as and, i as isNull, e as eq, v as desc } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./link-assets-DPpS-pFc.mjs";
async function criarProduto(db, args) {
  if (!args.name.trim()) throw new DomainError("nome obrigatório", "INVALID_NAME");
  if (!Number.isInteger(args.priceCents) || args.priceCents <= 0) {
    throw new DomainError("preço deve ser positivo", "INVALID_AMOUNT");
  }
  const [row] = await db.insert(products).values({
    userId: args.userId,
    name: args.name.trim(),
    description: args.description,
    priceCents: args.priceCents,
    imageAssetId: args.imageAssetId
  }).returning();
  return row;
}
async function listarProdutos(db, userId) {
  return db.select().from(products).where(and(eq(products.userId, userId), isNull(products.archivedAt))).orderBy(desc(products.createdAt));
}
async function atualizarProduto(db, args) {
  const [existing] = await db.select().from(products).where(and(eq(products.id, args.id), eq(products.userId, args.userId)));
  if (!existing) throw new NotFoundError("produto não encontrado");
  if (args.priceCents !== void 0 && (!Number.isInteger(args.priceCents) || args.priceCents <= 0)) {
    throw new DomainError("preço deve ser positivo", "INVALID_AMOUNT");
  }
  const [row] = await db.update(products).set({
    name: args.name?.trim() ?? existing.name,
    description: args.description ?? existing.description,
    priceCents: args.priceCents ?? existing.priceCents,
    imageAssetId: args.imageAssetId === void 0 ? existing.imageAssetId : args.imageAssetId,
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(products.id, args.id)).returning();
  return row;
}
async function arquivarProduto(db, args) {
  const res = await db.update(products).set({ archivedAt: /* @__PURE__ */ new Date() }).where(and(eq(products.id, args.id), eq(products.userId, args.userId))).returning({ id: products.id });
  if (res.length === 0) throw new NotFoundError("produto não encontrado");
}
export {
  arquivarProduto,
  atualizarProduto,
  criarProduto,
  listarProdutos
};
