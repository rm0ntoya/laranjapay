import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

async function audit(context: { adminUserId: string; ip: string; userAgent: string }, action: string, resource: string) {
  const { getDb } = await import('@/lib/server/db.server');
  const { adminAudit } = await import('@/services/admin/access');
  await adminAudit(getDb(), { actorUserId: context.adminUserId, action, resource, ip: context.ip, userAgent: context.userAgent, result: 'success' });
}

export const listarAnunciosFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarAnuncios } = await import('@/services/announcements');
    return listarAnuncios(getDb());
  });

export const criarAnuncioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    message: z.string().min(1).max(2000),
    scope: z.enum(['global', 'user']),
    targetUserId: z.string().uuid().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarAnuncio } = await import('@/services/announcements');
    const anuncio = await criarAnuncio(getDb(), { ...data, createdBy: context.adminUserId });
    await audit(context, 'admin.announcement.create', anuncio.id);
    return anuncio;
  });

export const desativarAnuncioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { desativarAnuncio } = await import('@/services/announcements');
    await desativarAnuncio(getDb(), data.id);
    await audit(context, 'admin.announcement.deactivate', data.id);
    return { ok: true as const };
  });
