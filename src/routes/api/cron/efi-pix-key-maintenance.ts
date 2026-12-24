import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { cronHandler } from '@/lib/server/cron-run';

/** GET e POST no mesmo handler: o disparo manual por curl usa GET, a Lambda usa POST.
 *  `cronHandler` autoriza, executa e registra a execução em `cron_runs` (ver cron-run.ts) —
 *  inclusive o try/catch, por isso o corpo aqui pode simplesmente lançar. */
const handler = cronHandler('efi-pix-key-maintenance', async () => {
  const { db } = await import('@/db/client');
  const { getEfiAddressKeys } = await import('@/lib/payments/instance');
  const { isEfiPixKeyEnabled } = await import('@/services/platform-settings');
  const { isEfiPixKeyEnvEnabled, EFI_PIX_KEY_CONFIG } = await import('@/config/efi-pix-key');

  // Ver temp-pix-key-maintenance: pular por configuração é sucesso, não falha.
  if (!isEfiPixKeyEnvEnabled() || !(await isEfiPixKeyEnabled(db))) {
    return { ok: true as const, skipped: 'disabled' as const };
  }
  const efi = await getEfiAddressKeys();
  if (!efi) return { ok: true as const, skipped: 'not_configured' as const };

  const { replenishPool, pollActivatingKeys } = await import('@/services/efi-pix-key-pool');
  const { expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys } = await import('@/services/efi-pix-key-expiration');

  const replenish = await replenishPool(db, efi, EFI_PIX_KEY_CONFIG);
  const activation = await pollActivatingKeys(db, efi, EFI_PIX_KEY_CONFIG);
  const expiration = await expireDueSessions(db);
  const deletionRequests = await requestDeletionForExpiringKeys(db, efi);
  const deletion = await pollDeletingKeys(db, efi, EFI_PIX_KEY_CONFIG);

  return { ok: true as const, replenish, activation, expiration, deletionRequests, deletion };
});

export const Route = createFileRoute('/api/cron/efi-pix-key-maintenance')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
