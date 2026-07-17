import { eq, inArray, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { efiPixKeys } from '@/db/schema';
import type { EfiAddressKeysClient } from '@/lib/payments/efi/address-keys';
import { tryClaimEfiPixKeyCreateSlot } from '@/services/platform-settings';
import { EFI_PIX_KEY_CONFIG } from '@/config/efi-pix-key';

const OCCUPIES_CAPACITY_STATUSES = [
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED',
] as const;

export interface ReplenishPoolOpts {
  poolTarget: number;
  poolMax: number;
  createIntervalSeconds: number;
}

/** Repõe o pool respeitando poolTarget/poolMax e o rate-limit entre criações — espelha
 *  replenishPool (src/services/temporary-pix-key-pool.ts). Nunca lança em erro da Efí —
 *  marca a linha local como ERROR e retorna o motivo.
 *
 *  DIFERENÇA relevante vs. Asaas: `createEfiAddressKeys().create()` (POST /v2/gn/evp)
 *  confirma a criação de forma SÍNCRONA — a Efí já devolve a chave pronta pra uso, sem
 *  estado intermediário tipo AWAITING_ACTIVATION. Por isso a chave vai direto de CREATING
 *  pra AVAILABLE aqui (nunca passa por ACTIVATING); `pollActivatingKeys` abaixo existe só
 *  por paridade de arquitetura com o pipeline Asaas, mas nunca encontra linhas de fato
 *  (ver comentário na função). Na Efí, `providerKeyId` guarda a própria chave EVP (é
 *  identificador E chave Pix ao mesmo tempo — diferente da Asaas, que separa os dois). */
export async function replenishPool(
  db: DB, efi: EfiAddressKeysClient, opts: ReplenishPoolOpts = EFI_PIX_KEY_CONFIG,
): Promise<{ created: boolean; reason?: string }> {
  const [{ occupied }] = await db.select({ occupied: count() }).from(efiPixKeys)
    .where(inArray(efiPixKeys.status, OCCUPIES_CAPACITY_STATUSES));
  if (occupied >= opts.poolMax) return { created: false, reason: 'POOL_MAX_REACHED' };

  const [{ available }] = await db.select({ available: count() }).from(efiPixKeys)
    .where(eq(efiPixKeys.status, 'AVAILABLE'));
  if (available >= opts.poolTarget) return { created: false, reason: 'POOL_TARGET_REACHED' };

  const claimed = await tryClaimEfiPixKeyCreateSlot(db, opts.createIntervalSeconds);
  if (!claimed) return { created: false, reason: 'RATE_LIMITED' };

  const [local] = await db.insert(efiPixKeys).values({ status: 'CREATING' }).returning();

  try {
    const providerKey = await efi.create();
    await db.update(efiPixKeys).set({
      providerKeyId: providerKey.key,
      status: 'AVAILABLE',
      activatedAt: new Date(),
    }).where(eq(efiPixKeys.id, local.id));
    return { created: true };
  } catch (err) {
    console.error('[efi-pix-key-pool] falha ao criar EVP na Efí', err);
    await db.update(efiPixKeys).set({
      status: 'ERROR',
      createAttempts: 1,
      lastError: err instanceof Error ? err.message.slice(0, 500) : String(err),
    }).where(eq(efiPixKeys.id, local.id));
    return { created: false, reason: 'PROVIDER_ERROR' };
  }
}

export interface PollActivatingOpts {
  activationTimeoutSeconds: number;
}

/** Espelha pollActivatingKeys (Asaas) por paridade de arquitetura/pipeline do cron, MAS
 *  na prática é inalcançável: replenishPool acima nunca deixa uma chave em ACTIVATING (a
 *  criação na Efí é síncrona, ver comentário lá). `EfiAddressKeysClient` também não expõe
 *  `get()`/`list()` (deliberado, ver comentário em address-keys.ts) — não haveria como
 *  consultar o status de uma chave presa mesmo que existisse uma. Esta função só varre
 *  por chaves ACTIVATING órfãs (não deveria haver nenhuma) e as marca ERROR se antigas
 *  demais, sem chamar a Efí — rede de segurança defensiva, não um caminho ativo. */
export async function pollActivatingKeys(
  db: DB, _efi: EfiAddressKeysClient, opts: PollActivatingOpts = EFI_PIX_KEY_CONFIG,
): Promise<{ activated: number; timedOut: number }> {
  const rows = await db.select().from(efiPixKeys).where(eq(efiPixKeys.status, 'ACTIVATING'));
  let timedOut = 0;

  for (const row of rows) {
    const ageSeconds = (Date.now() - row.createdAt.getTime()) / 1000;
    if (ageSeconds > opts.activationTimeoutSeconds) {
      await db.update(efiPixKeys).set({
        status: 'ERROR', lastError: `chave presa em ACTIVATING além de ${opts.activationTimeoutSeconds}s — estado inesperado, client Efí não expõe get() pra consultar`,
      }).where(eq(efiPixKeys.id, row.id));
      timedOut += 1;
    }
  }
  return { activated: 0, timedOut };
}
