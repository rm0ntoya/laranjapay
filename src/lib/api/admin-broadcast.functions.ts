import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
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

// ---------------------------------------------------------------------------
// Disparo em massa (Task 3): criação de campanha (não envia nada — o envio é
// feito só pelo cron /api/cron/broadcast-whatsapp, em lotes).
// ---------------------------------------------------------------------------

export const contarDestinatariosBroadcastWhatsappFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { countEligibleWhatsappUsers } = await import('@/services/broadcast-whatsapp');
    const total = await countEligibleWhatsappUsers(getDb());
    return { total };
  });

export const criarBroadcastWhatsappFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    imageAssetId: z.string().uuid(),
    caption: z.string().min(1).max(2000),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarBroadcastWhatsapp } = await import('@/services/broadcast-whatsapp');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    const broadcast = await criarBroadcastWhatsapp(db, {
      adminId: context.adminUserId,
      imageAssetId: data.imageAssetId,
      caption: data.caption,
    });
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.broadcast_whatsapp.create',
      resource: broadcast.id,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return broadcast;
  });

export const listarBroadcastsWhatsappFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listBroadcastsWhatsapp } = await import('@/services/broadcast-whatsapp');
    return listBroadcastsWhatsapp(getDb());
  });

export const obterBroadcastWhatsappFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getBroadcastWhatsapp } = await import('@/services/broadcast-whatsapp');
    return getBroadcastWhatsapp(getDb(), data.id);
  });
