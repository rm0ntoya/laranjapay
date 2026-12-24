import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts) —
 *  inclusive o try/catch, por isso o corpo aqui pode simplesmente lançar. */
const handler = cronHandler('temp-pix-key-maintenance', async () => {
  const { db } = await import('@/db/client');
  const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
  const { isTempPixKeyEnabled } = await import('@/services/platform-settings');
  const { isTempPixKeyEnvEnabled, TEMP_PIX_KEY_CONFIG } = await import('@/config/temporary-pix-key');

  // Desligado é execução legítima, não falha: o job rodou e decidiu não fazer nada.
  if (!isTempPixKeyEnvEnabled() || !(await isTempPixKeyEnabled(db))) {
    return { ok: true as const, skipped: 'disabled' as const };
  }

  const asaas = await getAsaasAddressKeys();
  const { replenishPool, pollActivatingKeys } = await import('@/services/temporary-pix-key-pool');
  const { expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys } = await import('@/services/temporary-pix-key-expiration');

  const replenish = await replenishPool(db, asaas, TEMP_PIX_KEY_CONFIG);
  const activation = await pollActivatingKeys(db, asaas, TEMP_PIX_KEY_CONFIG);
  const expiration = await expireDueSessions(db);
  const deletionRequests = await requestDeletionForExpiringKeys(db, asaas);
  const deletion = await pollDeletingKeys(db, asaas, TEMP_PIX_KEY_CONFIG);

  const { repairPendingCredits } = await import('@/services/temporary-pix-key-reconciliation');
  const reconciliation = await repairPendingCredits(db);

  return { ok: true as const, replenish, activation, expiration, deletionRequests, deletion, reconciliation };
});

export const Route = createFileRoute('/api/cron/temp-pix-key-maintenance')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
