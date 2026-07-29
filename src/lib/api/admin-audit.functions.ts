import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const listarAuditoriaFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    actorUserId: z.string().uuid().optional(),
    action: z.string().max(120).optional(),
    limit: z.number().int().min(1).max(100).default(30),
    offset: z.number().int().min(0).default(0),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarAuditoria } = await import('@/services/admin/audit');
    return listarAuditoria(getDb(), data);
  });
