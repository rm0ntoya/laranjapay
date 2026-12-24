import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

/** Monitoramento dos crons. Ver services/cron-monitor.ts para o porquê desta tela existir. */

export const listarStatusCronsFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarStatusCrons, limiteAtrasoMinutos } = await import('@/services/cron-monitor');
    const status = await listarStatusCrons(getDb());
    return status.map((s) => ({
      ...s,
      ultimaExecucao: s.ultimaExecucao?.toISOString() ?? null,
      ultimaComSucesso: s.ultimaComSucesso?.toISOString() ?? null,
      limiteAtrasoMin: s.intervaloMin === null ? null : limiteAtrasoMinutos(s.intervaloMin),
    }));
  });

export interface CronRunHistoricoItem {
  id: string;
  startedAt: string;
  durationMs: number | null;
  ok: boolean;
  /** `resultado` é jsonb (formato livre por job). Vai serializado como string porque o
   *  validador de retorno da server fn não aceita `unknown`, e a tela só o exibe como texto. */
  resultado: string | null;
  erro: string | null;
}

/** Histórico recente de um job — para ver o que ele retornou e o erro exato quando falhou. */
export const historicoCronFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ job: z.string().min(1).max(80), limit: z.number().int().min(1).max(100).optional() }))
  .handler(async ({ data }): Promise<CronRunHistoricoItem[]> => {
    const { getDb } = await import('@/lib/server/db.server');
    const { cronRuns } = await import('@/db/schema');
    const { desc, eq } = await import('drizzle-orm');

    const rows = await getDb()
      .select()
      .from(cronRuns)
      .where(eq(cronRuns.job, data.job))
      .orderBy(desc(cronRuns.startedAt))
      .limit(data.limit ?? 30);

    return rows.map((r) => ({
      id: r.id,
      startedAt: r.startedAt.toISOString(),
      durationMs: r.durationMs,
      ok: r.ok,
      resultado: r.resultado === null ? null : JSON.stringify(r.resultado),
      erro: r.erro,
    }));
  });
