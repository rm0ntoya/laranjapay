import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';
import { sql, eq, and, gte, count } from 'drizzle-orm';

export const getAppStatsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { apiRequestLogs } = await import('@/db/schema/api-request-logs');
    const { apiApps } = await import('@/db/schema');
    const db = getDb();

    // verificar ownership
    const [app] = await db.select({ id: apiApps.id }).from(apiApps)
      .where(and(eq(apiApps.id, data.appId), eq(apiApps.userId, context.userId)));
    if (!app) throw new Error('App não encontrado.');

    const now = new Date();
    const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
    const start30 = new Date(now); start30.setDate(start30.getDate() - 29); start30.setHours(0, 0, 0, 0);

    const [todayRow] = await db.select({ count: count() }).from(apiRequestLogs)
      .where(and(eq(apiRequestLogs.appId, data.appId), gte(apiRequestLogs.createdAt, startOfDay)));

    const [monthRow] = await db.select({ count: count() }).from(apiRequestLogs)
      .where(and(eq(apiRequestLogs.appId, data.appId), gte(apiRequestLogs.createdAt, start30)));

    const perDay = await db.execute<{ day: string; total: number }>(sql`
      SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date::text AS day,
             COUNT(*)::int AS total
      FROM api_request_logs
      WHERE app_id = ${data.appId}
        AND created_at >= ${start30.toISOString()}
      GROUP BY day ORDER BY day ASC
    `);

    const statusBreakdown = await db.execute<{ status_code: number; total: number }>(sql`
      SELECT status_code, COUNT(*)::int AS total
      FROM api_request_logs
      WHERE app_id = ${data.appId}
        AND created_at >= ${start30.toISOString()}
      GROUP BY status_code ORDER BY total DESC
    `);

    return {
      today: todayRow.count,
      last30Days: monthRow.count,
      perDay: perDay as unknown as Array<{ day: string; total: number }>,
      statusBreakdown: statusBreakdown as unknown as Array<{ status_code: number; total: number }>,
    };
  });
