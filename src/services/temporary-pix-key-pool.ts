import { eq, inArray, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeys } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { tryClaimTempPixKeyCreateSlot } from '@/services/platform-settings';
import { TEMP_PIX_KEY_CONFIG } from '@/config/temporary-pix-key';

const OCCUPIES_CAPACITY_STATUSES = [
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED',
] as const;

export interface ReplenishPoolOpts {
  poolTarget: number;
  poolMax: number;
  createIntervalSeconds: number;
}

/** Repõe o pool respeitando poolTarget/poolMax e o rate-limit entre criações (spec §7.2).
 *  Nunca lança em erro da Asaas — marca a linha local como ERROR e retorna o motivo. */
export async function replenishPool(
  db: DB, asaas: AsaasAddressKeysClient, opts: ReplenishPoolOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ created: boolean; reason?: string }> {
  const [{ occupied }] = await db.select({ occupied: count() }).from(temporaryPixKeys)
    .where(inArray(temporaryPixKeys.status, OCCUPIES_CAPACITY_STATUSES));
  if (occupied >= opts.poolMax) return { created: false, reason: 'POOL_MAX_REACHED' };

  const [{ available }] = await db.select({ available: count() }).from(temporaryPixKeys)
    .where(eq(temporaryPixKeys.status, 'AVAILABLE'));
  if (available >= opts.poolTarget) return { created: false, reason: 'POOL_TARGET_REACHED' };

  const claimed = await tryClaimTempPixKeyCreateSlot(db, opts.createIntervalSeconds);
  if (!claimed) return { created: false, reason: 'RATE_LIMITED' };

  const [local] = await db.insert(temporaryPixKeys).values({ status: 'CREATING' }).returning();

  try {
    const providerKey = await asaas.create();
    await db.update(temporaryPixKeys).set({
      providerKeyId: providerKey.id,
      pixKey: providerKey.key,
      providerStatus: providerKey.status,
      canBeDeleted: providerKey.canBeDeleted,
      status: providerKey.status === 'ACTIVE' ? 'AVAILABLE' : 'ACTIVATING',
      activatedAt: providerKey.status === 'ACTIVE' ? new Date() : null,
    }).where(eq(temporaryPixKeys.id, local.id));
    return { created: true };
  } catch (err) {
    console.error('[temp-pix-key-pool] falha ao criar EVP na Asaas', err);
    await db.update(temporaryPixKeys).set({
      status: 'ERROR',
      createAttempts: 1,
      lastErrorMessage: err instanceof Error ? err.message.slice(0, 500) : String(err),
    }).where(eq(temporaryPixKeys.id, local.id));
    return { created: false, reason: 'PROVIDER_ERROR' };
  }
}

export interface PollActivatingOpts {
  activationTimeoutSeconds: number;
}

/** Consulta chaves em ACTIVATING; promove pra AVAILABLE quando a Asaas confirma ACTIVE,
 *  ou marca ERROR se excedeu o timeout de ativação (spec §11 — "chave presa em ativação"). */
export async function pollActivatingKeys(
  db: DB, asaas: AsaasAddressKeysClient, opts: PollActivatingOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ activated: number; timedOut: number }> {
  const rows = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.status, 'ACTIVATING'));
  let activated = 0;
  let timedOut = 0;

  for (const row of rows) {
    if (!row.providerKeyId) continue;
    try {
      const providerKey = await asaas.get(row.providerKeyId);
      if (providerKey.status === 'ACTIVE') {
        await db.update(temporaryPixKeys).set({
          status: 'AVAILABLE', pixKey: providerKey.key, providerStatus: providerKey.status,
          canBeDeleted: providerKey.canBeDeleted, activatedAt: new Date(),
        }).where(eq(temporaryPixKeys.id, row.id));
        activated += 1;
        continue;
      }
      const ageSeconds = (Date.now() - row.createdAt.getTime()) / 1000;
      if (ageSeconds > opts.activationTimeoutSeconds) {
        await db.update(temporaryPixKeys).set({
          status: 'ERROR', lastErrorMessage: `ativação excedeu ${opts.activationTimeoutSeconds}s (status Asaas: ${providerKey.status})`,
        }).where(eq(temporaryPixKeys.id, row.id));
        timedOut += 1;
      }
    } catch (err) {
      console.error('[temp-pix-key-pool] falha ao consultar chave em ativação', row.id, err);
    }
  }
  return { activated, timedOut };
}
