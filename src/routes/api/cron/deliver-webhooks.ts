import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts) —
 *  inclusive o try/catch, por isso o corpo aqui pode simplesmente lançar. */
const handler = cronHandler('deliver-webhooks', async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { deliverPendingWebhooks } = await import('@/services/webhook-delivery');
  const { limparCronRunsAntigos } = await import('@/services/cron-monitor');
  const db = getDb();
  await deliverPendingWebhooks(db);
  // Retenção do próprio histórico de crons: este é o job diário mais barato para carregá-la.
  // Sem isso, `temp-pix-key-maintenance` (1/min) sozinho escreve ~43k linhas/mês.
  const limpeza = await limparCronRunsAntigos(db);
  return { ok: true as const, cronRunsRemovidos: limpeza.removidos };
});

export const Route = createFileRoute('/api/cron/deliver-webhooks')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
