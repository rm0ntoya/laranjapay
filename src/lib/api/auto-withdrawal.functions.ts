import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const getAutoWithdrawalFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAutoWithdrawal } = await import('@/services/auto-withdrawal');
    const { centsToReais } = await import('@/adapters/money');
    const cfg = await getAutoWithdrawal(getDb(), context.userId);
    if (!cfg) return { config: null };
    return {
      config: {
        enabled: cfg.enabled,
        thresholdReais: centsToReais(cfg.thresholdCents),
        pixKey: cfg.pixKey,
        pixKeyType: cfg.pixKeyType,
        recipientName: cfg.recipientName,
        recipientDocument: cfg.recipientDocument,
        lastRunAt: cfg.lastRunAt,
      },
    };
  });

export const saveAutoWithdrawalFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    enabled: z.boolean(),
    thresholdReais: z.number().positive(),
    pixKey: z.string().min(1).max(140),
    pixKeyType: z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']),
    recipientName: z.string().min(1).max(140),
    recipientDocument: z.string().max(20).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { saveAutoWithdrawal } = await import('@/services/auto-withdrawal');
    const { reaisToCents } = await import('@/adapters/money');
    await saveAutoWithdrawal(getDb(), context.userId, {
      enabled: data.enabled,
      thresholdCents: reaisToCents(data.thresholdReais),
      pixKey: data.pixKey,
      pixKeyType: data.pixKeyType,
      recipientName: data.recipientName,
      recipientDocument: data.recipientDocument,
    });
    return { ok: true as const };
  });
