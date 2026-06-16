import { eq, and, isNull, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { products, type Product } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface CriarProdutoArgs {
  userId: string; name: string; description?: string; priceCents: number; imageAssetId?: string;
}

export async function criarProduto(db: DB, args: CriarProdutoArgs): Promise<Product> {
  if (!args.name.trim()) throw new DomainError('nome obrigatório', 'INVALID_NAME');
  if (!Number.isInteger(args.priceCents) || args.priceCents <= 0) {
    throw new DomainError('preço deve ser positivo', 'INVALID_AMOUNT');
  }
  const [row] = await db.insert(products).values({
    userId: args.userId, name: args.name.trim(), description: args.description,
    priceCents: args.priceCents, imageAssetId: args.imageAssetId,
  }).returning();
  return row;
}

export async function listarProdutos(db: DB, userId: string): Promise<Product[]> {
  return db.select().from(products)
    .where(and(eq(products.userId, userId), isNull(products.archivedAt)))
    .orderBy(desc(products.createdAt));
}

export interface AtualizarProdutoArgs {
  userId: string; id: string; name?: string; description?: string; priceCents?: number; imageAssetId?: string | null;
}

export async function atualizarProduto(db: DB, args: AtualizarProdutoArgs): Promise<Product> {
  const [existing] = await db.select().from(products)
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)));
  if (!existing) throw new NotFoundError('produto não encontrado');
  if (args.priceCents !== undefined && (!Number.isInteger(args.priceCents) || args.priceCents <= 0)) {
    throw new DomainError('preço deve ser positivo', 'INVALID_AMOUNT');
  }
  const [row] = await db.update(products).set({
    name: args.name?.trim() ?? existing.name,
    description: args.description ?? existing.description,
    priceCents: args.priceCents ?? existing.priceCents,
    imageAssetId: args.imageAssetId === undefined ? existing.imageAssetId : args.imageAssetId,
    updatedAt: new Date(),
  }).where(eq(products.id, args.id)).returning();
  return row;
}

export async function arquivarProduto(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db.update(products).set({ archivedAt: new Date() })
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)))
    .returning({ id: products.id });
  if (res.length === 0) throw new NotFoundError('produto não encontrado');
}
