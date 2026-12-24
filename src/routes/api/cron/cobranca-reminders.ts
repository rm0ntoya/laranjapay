import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts). */
const handler = cronHandler('cobranca-reminders', async () => {
  const { db } = await import('@/db/client');
  const { findDueReminders, sendReminder } = await import('@/services/cobranca-reminders');
  const { getPixProvider } = await import('@/lib/payments/instance');

  const due = await findDueReminders(db, new Date());
  let sent = 0;
  let failed = 0;
  // Ver boleto-reminders: falha individual não derruba a fila; falha do lote sobe.
  for (const item of due) {
    try {
      const { walletFromProvider } = await import('@/lib/payments/types');
      const wallet = walletFromProvider(item.cobranca.provider);
      const pix = await getPixProvider(wallet);
      const result = await sendReminder(db, pix, item.cobranca, item.config, item.target, item.originalCobrancaId);
      if (result.sent) sent += 1;
      else failed += 1;
    } catch (e) {
      failed += 1;
      console.error('[cron/cobranca-reminders] falha ao enviar lembrete individual:', e);
    }
  }
  return { ok: true as const, due: due.length, sent, failed };
});

export const Route = createFileRoute('/api/cron/cobranca-reminders')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
