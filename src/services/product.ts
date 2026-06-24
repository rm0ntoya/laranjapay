import { eq, and, isNull, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import { products, offers, type Product, type Offer } from "@/db/schema";
import { DomainError, NotFoundError } from "@/lib/errors";
import { MIN_PIX_CENTS } from "@/domain/fee/fee-engine";

export interface CriarProdutoArgs {
  userId: string;
  name: string;
  description?: string;
  imageAssetId?: string;
}

export async function criarProduto(
  db: DB,
  args: CriarProdutoArgs,
): Promise<{ product: Product; defaultOffer: Offer }> {
  if (!args.name.trim()) throw new DomainError("nome obrigatório", "INVALID_NAME");
  return db.transaction(async (tx) => {
    const [product] = await tx
      .insert(products)
      .values({
        userId: args.userId,
        name: args.name.trim(),
        description: args.description,
        imageAssetId: args.imageAssetId,
      })
      .returning();
    const [defaultOffer] = await tx
      .insert(offers)
      .values({
        productId: product.id,
        internalName: "Padrão",
        priceCents: null,
        isActive: false,
      })
      .returning();
    return { product, defaultOffer };
  });
}

export async function listarProdutos(db: DB, userId: string): Promise<Product[]> {
  return db
    .select()
    .from(products)
    .where(and(eq(products.userId, userId), isNull(products.archivedAt)))
    .orderBy(desc(products.createdAt));
}

export interface AtualizarProdutoArgs {
  userId: string;
  id: string;
  name?: string;
  description?: string;
  imageAssetId?: string | null;
}

export async function atualizarProduto(db: DB, args: AtualizarProdutoArgs): Promise<Product> {
  const [existing] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)));
  if (!existing) throw new NotFoundError("produto não encontrado");
  const [row] = await db
    .update(products)
    .set({
      name: args.name?.trim() ?? existing.name,
      description: args.description ?? existing.description,
      imageAssetId: args.imageAssetId === undefined ? existing.imageAssetId : args.imageAssetId,
      updatedAt: new Date(),
    })
    .where(eq(products.id, args.id))
    .returning();
  return row;
}

export async function arquivarProduto(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db
    .update(products)
    .set({ archivedAt: new Date() })
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)))
    .returning({ id: products.id });
  if (res.length === 0) throw new NotFoundError("produto não encontrado");
}

export interface CriarOfertaArgs {
  userId: string;
  productId: string;
  internalName: string;
  priceCents?: number | null;
  billingType?: "one_time" | "recurring";
}

async function assertProdutoDoUsuario(db: DB, userId: string, productId: string): Promise<void> {
  const [p] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.userId, userId)));
  if (!p) throw new NotFoundError("produto não encontrado");
}

export async function criarOferta(db: DB, args: CriarOfertaArgs): Promise<Offer> {
  if (!args.internalName.trim())
    throw new DomainError("nome da oferta obrigatório", "INVALID_NAME");
  if (args.billingType === "recurring")
    throw new DomainError("cobrança recorrente ainda não suportada", "BILLING_TYPE_NOT_SUPPORTED");
  if (
    args.priceCents != null &&
    (!Number.isInteger(args.priceCents) || args.priceCents < MIN_PIX_CENTS)
  ) {
    throw new DomainError(
      `preço mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")}`,
      "INVALID_AMOUNT",
    );
  }
  await assertProdutoDoUsuario(db, args.userId, args.productId);
  const [row] = await db
    .insert(offers)
    .values({
      productId: args.productId,
      internalName: args.internalName.trim(),
      priceCents: args.priceCents ?? null,
      isActive: args.priceCents != null && args.priceCents > 0,
    })
    .returning();
  return row;
}

export interface AtualizarOfertaArgs {
  userId: string;
  offerId: string;
  internalName?: string;
  priceCents?: number | null;
  isActive?: boolean;
}

export async function atualizarOferta(db: DB, args: AtualizarOfertaArgs): Promise<Offer> {
  const [existing] = await db
    .select({ offer: offers, ownerId: products.userId })
    .from(offers)
    .innerJoin(products, eq(offers.productId, products.id))
    .where(eq(offers.id, args.offerId));
  if (!existing || existing.ownerId !== args.userId)
    throw new NotFoundError("oferta não encontrada");
  if (
    args.priceCents != null &&
    (!Number.isInteger(args.priceCents) || args.priceCents < MIN_PIX_CENTS)
  ) {
    throw new DomainError(
      `preço mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")}`,
      "INVALID_AMOUNT",
    );
  }
  const nextPriceCents =
    args.priceCents === undefined ? existing.offer.priceCents : args.priceCents;
  const nextIsActive =
    args.isActive !== undefined ? args.isActive : nextPriceCents != null && nextPriceCents > 0;
  if (nextIsActive && (nextPriceCents == null || nextPriceCents <= 0)) {
    throw new DomainError("oferta sem preço não pode ser ativada", "OFFER_PRICE_REQUIRED");
  }
  const [row] = await db
    .update(offers)
    .set({
      internalName: args.internalName?.trim() ?? existing.offer.internalName,
      priceCents: nextPriceCents,
      isActive: nextIsActive,
      updatedAt: new Date(),
    })
    .where(eq(offers.id, args.offerId))
    .returning();
  return row;
}

export async function listarOfertas(db: DB, userId: string, productId: string): Promise<Offer[]> {
  await assertProdutoDoUsuario(db, userId, productId);
  return db
    .select()
    .from(offers)
    .where(eq(offers.productId, productId))
    .orderBy(desc(offers.createdAt));
}

export async function listarOfertasAtivas(
  db: DB,
  userId: string,
): Promise<(Offer & { productName: string })[]> {
  const rows = await db
    .select({ offer: offers, productName: products.name })
    .from(offers)
    .innerJoin(products, eq(offers.productId, products.id))
    .where(and(eq(products.userId, userId), eq(offers.isActive, true)))
    .orderBy(desc(offers.createdAt));
  return rows.map((r) => ({ ...r.offer, productName: r.productName }));
}
