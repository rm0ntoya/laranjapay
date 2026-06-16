import { createServerFn, createMiddleware } from '@tanstack/react-start';
import { z } from 'zod';

export const adminMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { requireUserId } = await import('@/lib/session');
  const { getDb } = await import('@/lib/server/db.server');
  const { assertAdmin } = await import('@/services/admin/access');
  const { getRequestHeaders } = await import('@tanstack/react-start/server');
  const { clientIpFrom } = await import('@/lib/server/rate-limit');

  const userId = await requireUserId();
  await assertAdmin(getDb(), userId);

  const headers = getRequestHeaders();
  const ip = clientIpFrom(headers);
  const userAgent = String((headers as unknown as Record<string, string | undefined>)['user-agent'] ?? '');
  return next({ context: { adminUserId: userId, ip, userAgent } });
});

export const getAdminFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getUserId } = await import('@/lib/session');
  const { getDb } = await import('@/lib/server/db.server');
  const { getAdminRole } = await import('@/services/admin/access');
  const userId = (await getUserId()) ?? null;
  if (!userId) return { userId: null, role: null as 'user' | 'admin' | null };
  return { userId, role: await getAdminRole(getDb(), userId) };
});

export const getAdminMetricsFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ periodo: z.enum(['hoje', '7d', '30d', 'total']) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterMetricasAdmin } = await import('@/services/admin/metrics');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    const metrics = await obterMetricasAdmin(db, data.periodo);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.metrics.view',
      resource: data.periodo, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return metrics;
  });

export const getAdminBalanceFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { bspay } = await import('@/lib/bspay/instance');
    try {
      return { ok: true as const, ...(await bspay.getBalance()) };
    } catch {
      return { ok: false as const, availableCents: 0, blockedCents: 0, pendingCents: 0, totalCents: 0 };
    }
  });
