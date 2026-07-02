import { createServerFn } from '@tanstack/react-start';
import { adminMiddleware } from './admin.functions';

export const iniciarSessaoBroadcastFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const { iniciarSessaoBroadcast } = await import('@/services/admin-broadcast-whatsapp');
    const { adminAudit } = await import('@/services/admin/access');
    const { getDb } = await import('@/lib/server/db.server');
    const result = await iniciarSessaoBroadcast();
    await adminAudit(getDb(), {
      actorUserId: context.adminUserId,
      action: 'admin.broadcast_whatsapp.connect',
      resource: 'admin-broadcast',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return result;
  });

export const statusSessaoBroadcastFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { statusSessaoBroadcast } = await import('@/services/admin-broadcast-whatsapp');
    return statusSessaoBroadcast();
  });

export const desconectarSessaoBroadcastFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const { desconectarSessaoBroadcast } = await import('@/services/admin-broadcast-whatsapp');
    const { adminAudit } = await import('@/services/admin/access');
    const { getDb } = await import('@/lib/server/db.server');
    await desconectarSessaoBroadcast();
    await adminAudit(getDb(), {
      actorUserId: context.adminUserId,
      action: 'admin.broadcast_whatsapp.disconnect',
      resource: 'admin-broadcast',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
