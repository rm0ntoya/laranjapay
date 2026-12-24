import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts). */
const handler = cronHandler('liberar-comissoes', async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { liberarComissoesVencidas, getCommissionReleaseDays } = await import('@/services/affiliate-release');
  const db = getDb();
  const releaseDays = await getCommissionReleaseDays(db);
  return liberarComissoesVencidas(db, { releaseDays });
});

export const Route = createFileRoute('/api/cron/liberar-comissoes')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
