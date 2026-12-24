import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts). */
const handler = cronHandler('boleto-reminders', async () => {
  const { db } = await import('@/db/client');
  const { findDueBoletoReminders, sendBoletoReminder } = await import('@/services/boleto-reminders');

  const due = await findDueBoletoReminders(db, new Date());
  let sent = 0;
  let failed = 0;
  // O try/catch POR ITEM continua: um lembrete que falha não pode abortar a fila inteira.
  // Já a falha do lote todo sobe para o cronHandler, que registra e devolve 500.
  for (const item of due) {
    try {
      const result = await sendBoletoReminder(db, item.boleto, item.kind);
      if (result.sent) sent += 1;
      else failed += 1;
    } catch (e) {
      failed += 1;
      console.error('[cron/boleto-reminders] falha ao enviar lembrete individual:', e);
    }
  }
  return { ok: true as const, due: due.length, sent, failed };
});

export const Route = createFileRoute('/api/cron/boleto-reminders')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
