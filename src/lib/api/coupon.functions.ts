import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarCuponsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarCupons } = await import('@/services/coupon');
    return listarCupons(getDb(), context.userId);
  });

export const criarCupomFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    code: z.string().min(1).max(40),
    discountType: z.enum(['percent', 'fixed']),
    discountValue: z.number().int().positive(),
    paymentLinkId: z.string().uuid().nullable().optional(),
    maxRedemptions: z.number().int().nonnegative().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarCupom } = await import('@/services/coupon');
    return criarCupom(getDb(), {
      userId: context.userId,
      code: data.code,
      discountType: data.discountType,
      discountValue: data.discountValue,
      paymentLinkId: data.paymentLinkId ?? null,
      maxRedemptions: data.maxRedemptions ?? null,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
    });
  });

export const excluirCupomFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { excluirCupom } = await import('@/services/coupon');
    await excluirCupom(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });
