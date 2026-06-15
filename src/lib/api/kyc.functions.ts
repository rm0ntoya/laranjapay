import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/server/authed-fn';

export const startKycFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { startKyc } = await import('@/services/kyc');
    const { didit } = await import('@/lib/didit/instance');
    const { eq } = await import('drizzle-orm');
    const { users } = await import('@/db/schema');

    const db = getDb();
    const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, context.userId));

    return startKyc(db, didit, {
      userId: context.userId,
      email: u?.email,
      appUrl: process.env.APP_URL!,
    });
  });

export const kycStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { assertKycApproved } = await import('@/services/gating');
    try {
      await assertKycApproved(getDb(), context.userId);
      return { status: 'approved' as const };
    } catch {
      return { status: 'pending' as const };
    }
  });
