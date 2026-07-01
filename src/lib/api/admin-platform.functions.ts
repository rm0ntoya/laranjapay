import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const getPlatformSettingsFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { isKycEnabled } = await import('@/services/platform-settings');
  return { kycEnabled: await isKycEnabled(getDb()) };
});

export const setKycEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setKycEnabled } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setKycEnabled(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: data.enabled ? 'admin.platform.kyc_enable' : 'admin.platform.kyc_disable',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
