import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

export const definirPinFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ pin: z.string().regex(/^\d{6}$/) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setSecurityKey } = await import('@/services/security-key');

    await setSecurityKey(getDb(), context.userId, data.pin);
    return { ok: true as const };
  });

export const statusSegurancaFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { assertKycApproved } = await import('@/services/gating');
    const { eq } = await import('drizzle-orm');
    const { securityKeys } = await import('@/db/schema');

    const db = getDb();
    const userId = context.userId;

    let docOk = false;
    try {
      await assertKycApproved(db, userId);
      docOk = true;
    } catch {
      docOk = false;
    }

    const [row] = await db.select({ userId: securityKeys.userId })
      .from(securityKeys)
      .where(eq(securityKeys.userId, userId));
    const pinOk = !!row;

    return { docOk, pinOk, twoFaOk: false as const };
  });
