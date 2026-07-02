import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const getWhatsappFeeConfigFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getWhatsappFeeConfig } = await import('@/services/whatsapp-fee');
  const cfg = await getWhatsappFeeConfig(getDb());
  return {
    platformNumberPercentBps: cfg.platformNumberPercentBps,
    platformNumberFixedCents: cfg.platformNumberFixedCents,
    ownNumberPercentBps: cfg.ownNumberPercentBps,
    ownNumberFixedCents: cfg.ownNumberFixedCents,
  };
});

export const setWhatsappFeeConfigFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    platformNumberPercentBps: z.number().int().min(0).max(10000),
    platformNumberFixedCents: z.number().int().min(0),
    ownNumberPercentBps: z.number().int().min(0).max(10000),
    ownNumberFixedCents: z.number().int().min(0),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setWhatsappFeeConfig } = await import('@/services/whatsapp-fee');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setWhatsappFeeConfig(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.whatsapp_fee.update',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
