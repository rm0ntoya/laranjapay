import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts). */
const handler = cronHandler('card-balance-release', async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { liberarSaldoCartaoVencido } = await import('@/services/card-balance-release');
  return liberarSaldoCartaoVencido(getDb());
});

export const Route = createFileRoute('/api/cron/card-balance-release')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
