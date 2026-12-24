import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';
import { adminMiddleware } from './admin.functions';

const statusSchema = z.enum(['pending', 'confirmed', 'received', 'refused', 'refunded', 'chargeback']);

const filtrosSchema = z
  .object({
    status: statusSchema.optional(),
    limit: z.number().int().min(1).max(100).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .optional();

export const listarCardVendasFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(filtrosSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarCardVendas } = await import('@/services/card-vendas');
    return listarCardVendas(getDb(), context.userId, data ?? {});
  });

export const listarCardVendasAdminFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(filtrosSchema)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarCardVendasAdmin } = await import('@/services/card-vendas');
    return listarCardVendasAdmin(getDb(), data ?? {});
  });
