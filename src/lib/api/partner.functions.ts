import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const setPartnerEnabledFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ userId: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await db.update(users).set({ partnerEnabled: data.enabled }).where(eq(users.id, data.userId));
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: data.enabled ? 'admin.user.partner.enable' : 'admin.user.partner.disable',
      resource: data.userId, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return { ok: true as const };
  });
