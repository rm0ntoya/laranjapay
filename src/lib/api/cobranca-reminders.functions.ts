import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const upsertSchema = z.object({
  channel: z.enum(['email', 'whatsapp']),
  kind: z.enum(['reminder', 'thank_you']),
  stepNumber: z.number().int().min(1).max(3).nullable().optional(),
  delayMinutes: z.number().int().positive().nullable().optional(),
  messageTemplate: z.string().min(1).max(2000),
  discountPercent: z.number().int().min(0).max(100).nullable().optional(),
  enabled: z.boolean().optional(),
  bumpTitle: z.string().max(140).nullable().optional(),
  bumpDescription: z.string().max(500).nullable().optional(),
  bumpAmountCents: z.number().int().positive().nullable().optional(),
});

export const listChargeMessageConfigsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getChargeMessageConfigs } = await import('@/services/cobranca-reminders');
    return getChargeMessageConfigs(getDb(), context.userId);
  });

export const upsertChargeMessageConfigFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(upsertSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { upsertChargeMessageConfig } = await import('@/services/cobranca-reminders');
    return upsertChargeMessageConfig(getDb(), context.userId, data);
  });

export const listarReminderLogsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listReminderSendLogs } = await import('@/services/cobranca-reminders');
    return listReminderSendLogs(getDb(), context.userId, 20);
  });

export const deleteChargeMessageConfigFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deleteChargeMessageConfig } = await import('@/services/cobranca-reminders');
    await deleteChargeMessageConfig(getDb(), data.id, context.userId);
    return { ok: true as const };
  });
