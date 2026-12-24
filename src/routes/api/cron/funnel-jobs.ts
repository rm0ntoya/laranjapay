import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts) —
 *  inclusive o try/catch, por isso o corpo aqui pode simplesmente lançar. */
const handler = cronHandler('funnel-jobs', async () => {
  const { db } = await import('@/db/client');
  const { processDueJobs } = await import('@/services/funnels/funnel-jobs.service');
  return { ok: true as const, ...(await processDueJobs(db)) };
});

export const Route = createFileRoute('/api/cron/funnel-jobs')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
