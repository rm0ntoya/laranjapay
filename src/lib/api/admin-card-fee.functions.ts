import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const getCardFeeConfigFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getCardFeeTiers, getCardSettings } = await import('@/services/card-fee');
  const db = getDb();
  const [tiers, settings] = await Promise.all([getCardFeeTiers(db), getCardSettings(db)]);
  return {
    tiers: tiers.map(t => ({
      id: t.id, minInstallments: t.minInstallments, maxInstallments: t.maxInstallments,
      costPercentBps: t.costPercentBps, costFixedCents: t.costFixedCents,
      chargedPercentBps: t.chargedPercentBps, chargedFixedCents: t.chargedFixedCents,
    })),
    ...settings,
  };
});

const tierSchema = z.object({
  id: z.enum(['a_vista', 'p2_6', 'p7_12', 'p13_21']),
  costPercentBps: z.number().int().min(0).max(10000),
  costFixedCents: z.number().int().min(0),
});

export const setCardFeeConfigFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    tiers: z.array(tierSchema).length(4),
    marginPercentBps: z.number().int().min(0).max(10000),
    marginFixedCents: z.number().int().min(0),
    holdDays: z.number().int().min(0).max(90),
    minAmountCents: z.number().int().min(0),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setCardFeeConfig } = await import('@/services/card-fee');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setCardFeeConfig(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.card_fee.update',
      resource: 'global', ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return { ok: true as const };
  });
