import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const scriptInputSchema = z.object({
  title: z.string().min(1).max(140),
  shortDescription: z.string().min(1).max(200),
  description: z.string().min(1),
  imageUrl: z.string().url().refine((u) => /^https?:$/.test(new URL(u).protocol), 'URL deve ser http(s)'),
  downloadUrl: z.string().url().refine((u) => /^https?:$/.test(new URL(u).protocol), 'URL deve ser http(s)'),
  active: z.boolean().optional(),
});

export const listScriptsFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listAllScripts } = await import('@/services/scripts');
    return listAllScripts(getDb());
  });

export const createScriptFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(scriptInputSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { createScript } = await import('@/services/scripts');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    const script = await createScript(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.script.create',
      resource: script.id, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return script;
  });

export const updateScriptFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(scriptInputSchema.extend({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { updateScript } = await import('@/services/scripts');
    const { adminAudit } = await import('@/services/admin/access');
    const { id, ...input } = data;
    const db = getDb();
    const script = await updateScript(db, id, input);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.script.update',
      resource: id, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return script;
  });

export const deleteScriptFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deleteScript } = await import('@/services/scripts');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await deleteScript(db, data.id);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.script.delete',
      resource: data.id, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return { ok: true as const };
  });
