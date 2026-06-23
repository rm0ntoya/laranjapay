import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Inicia o setup do 2FA: gera secret e retorna a URL otpauth (pro QR) + secret manual. */
export const start2faFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { start2FA } = await import('@/services/two-factor');
    return start2FA(getDb(), context.userId);
  });

/** Confirma o primeiro código e ativa o 2FA. Retorna os códigos de recuperação (mostrar 1x). */
export const enable2faFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ token: z.string().min(6).max(12) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { enable2FA } = await import('@/services/two-factor');
    return enable2FA(getDb(), context.userId, data.token);
  });

export const disable2faFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ token: z.string().min(6).max(12) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { disable2FA } = await import('@/services/two-factor');
    await disable2FA(getDb(), context.userId, data.token);
    return { ok: true as const };
  });

export const status2faFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { is2FAEnabled } = await import('@/services/two-factor');
    return { enabled: await is2FAEnabled(getDb(), context.userId) };
  });
