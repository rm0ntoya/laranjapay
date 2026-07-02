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

// ---------------------------------------------------------------------------
// Disparo em massa por Email (Task 4): criação de campanha (não envia nada — o
// envio é feito só pelo cron /api/cron/broadcast-email, em lotes) + preview.
// ---------------------------------------------------------------------------

export const contarDestinatariosBroadcastEmailFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { countEligibleEmailUsers } = await import('@/services/broadcast-email');
    const total = await countEligibleEmailUsers(getDb());
    return { total };
  });

/** Renderiza o HTML do disparo (com rodapé de descadastro injetado) SEM mandar
 *  nada e SEM tocar no banco — alimenta o `<iframe sandbox>` de preview da UI. */
export const previewBroadcastEmailFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ htmlBody: z.string() }))
  .handler(async ({ data }) => {
    const { previewBroadcastEmail } = await import('@/services/broadcast-email');
    return { html: previewBroadcastEmail(data.htmlBody) };
  });

export const criarBroadcastEmailFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    subject: z.string().min(1).max(500),
    htmlBody: z.string().min(1).max(200000),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarBroadcastEmail } = await import('@/services/broadcast-email');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    const broadcast = await criarBroadcastEmail(db, {
      adminId: context.adminUserId,
      subject: data.subject,
      htmlBody: data.htmlBody,
    });
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.broadcast_email.create',
      resource: broadcast.id,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return broadcast;
  });

export const listarBroadcastsEmailFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listBroadcastsEmail } = await import('@/services/broadcast-email');
    return listBroadcastsEmail(getDb());
  });

export const obterBroadcastEmailFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getBroadcastEmail } = await import('@/services/broadcast-email');
    return getBroadcastEmail(getDb(), data.id);
  });
