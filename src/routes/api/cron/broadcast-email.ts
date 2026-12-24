import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts) —
 *  inclusive o try/catch, por isso o corpo aqui pode simplesmente lançar. */
const handler = cronHandler('broadcast-email', async () => {
  const { db } = await import('@/db/client');
  const { findNextActiveEmailBroadcast, processarLoteBroadcastEmail } = await import('@/services/broadcast-email');

  const broadcast = await findNextActiveEmailBroadcast(db);
  if (!broadcast) return { ok: true as const, active: false };
  return { ok: true as const, active: true, ...(await processarLoteBroadcastEmail(db, broadcast.id)) };
});

export const Route = createFileRoute('/api/cron/broadcast-email')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
