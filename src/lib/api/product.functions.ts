import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarProdutosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarProdutos } = await import('@/services/product');
    return listarProdutos(getDb(), context.userId);
  });

export const criarProdutoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(500).optional(),
    imageAssetId: z.string().uuid().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarProduto } = await import('@/services/product');
    return criarProduto(getDb(), { userId: context.userId, ...data });
  });

export const atualizarProdutoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    id: z.string().uuid(),
    name: z.string().min(1).max(120).optional(),
    description: z.string().max(500).optional(),
    imageAssetId: z.string().uuid().nullable().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarProduto } = await import('@/services/product');
    return atualizarProduto(getDb(), { userId: context.userId, ...data });
  });

export const arquivarProdutoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { arquivarProduto } = await import('@/services/product');
    await arquivarProduto(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

export const listarOfertasFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ productId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarOfertas } = await import('@/services/product');
    return listarOfertas(getDb(), context.userId, data.productId);
  });

export const listarOfertasAtivasFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarOfertasAtivas } = await import('@/services/product');
    return listarOfertasAtivas(getDb(), context.userId);
  });

export const criarOfertaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    productId: z.string().uuid(),
    internalName: z.string().min(1).max(120),
    priceCents: z.number().int().positive().nullable().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarOferta } = await import('@/services/product');
    return criarOferta(getDb(), { userId: context.userId, ...data });
  });

export const atualizarOfertaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    offerId: z.string().uuid(),
    internalName: z.string().min(1).max(120).optional(),
    priceCents: z.number().int().positive().nullable().optional(),
    isActive: z.boolean().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarOferta } = await import('@/services/product');
    return atualizarOferta(getDb(), { userId: context.userId, ...data });
  });
