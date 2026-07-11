import { createServerFn } from '@tanstack/react-start';
import { adminMiddleware } from './admin.functions';

/** Status agregado do pool de chaves Pix temporárias (spec 2026-07-10), pra visão admin. */
export const getTempPixKeyPoolStatusFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { temporaryPixKeys, platformSettings } = await import('@/db/schema');
    const { count } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({ status: temporaryPixKeys.status, n: count() })
      .from(temporaryPixKeys).groupBy(temporaryPixKeys.status);

    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = r.n;

    const occupied = ['CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED']
      .reduce((acc, s) => acc + (byStatus[s] ?? 0), 0);

    const [settings] = await db.select({ v: platformSettings.tempPixKeyLastCreateAttemptAt }).from(platformSettings);

    return {
      available: byStatus.AVAILABLE ?? 0,
      occupied,
      byStatus,
      lastCreateAttemptAt: settings?.v ? settings.v.toISOString() : null,
    };
  });
