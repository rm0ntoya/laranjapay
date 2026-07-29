import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const periodoSchema = z.object({ periodo: z.enum(['hoje', '7d', '30d', 'total']) });

export const getAdminSeriesFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(periodoSchema)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterSerieTemporalAdmin } = await import('@/services/admin/metrics');
    return obterSerieTemporalAdmin(getDb(), data.periodo);
  });

export const getAdminReceitaPorCarteiraFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(periodoSchema)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterReceitaPorCarteira } = await import('@/services/admin/metrics');
    return obterReceitaPorCarteira(getDb(), data.periodo);
  });
