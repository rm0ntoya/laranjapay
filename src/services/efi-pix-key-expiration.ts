import { and, eq, inArray, lte } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { efiPixKeys, efiPixKeySessions } from '@/db/schema';
import type { EfiAddressKeysClient } from '@/lib/payments/efi/address-keys';
import { EFI_PIX_KEY_CONFIG } from '@/config/efi-pix-key';

/** Expira sessões vencidas — espelha expireDueSessions (Asaas). O UPDATE condicional
 *  `WHERE status = 'ACTIVE'` serve de claim atômico: se 2 execuções de cron sobrepostas
 *  rodarem ao mesmo tempo, só uma consegue mover cada sessão (a segunda afeta 0 linhas
 *  pra essa sessão específica). */
export async function expireDueSessions(db: DB): Promise<{ expired: number }> {
  const due = await db.select().from(efiPixKeySessions)
    .where(and(eq(efiPixKeySessions.status, 'ACTIVE'), lte(efiPixKeySessions.expiresAt, new Date())));

  let expired = 0;
  for (const session of due) {
    const didExpire = await db.transaction(async (tx) => {
      const moved = await tx.update(efiPixKeySessions)
        .set({ status: 'CLOSING', closeReason: 'TTL_EXPIRED' })
        .where(and(eq(efiPixKeySessions.id, session.id), eq(efiPixKeySessions.status, 'ACTIVE')))
        .returning();
      if (moved.length === 0) return false;

      await tx.update(efiPixKeys)
        .set({ status: 'EXPIRING' })
        .where(and(eq(efiPixKeys.id, session.efiPixKeyId), eq(efiPixKeys.status, 'ASSIGNED')));
      return true;
    });
    if (didExpire) expired += 1;
  }
  return { expired };
}

/** Transição final compartilhada: aposenta a chave (RETIRED) e fecha a sessão associada
 *  (CLOSED). Espelha finalizeRetiredKey (Asaas). */
async function finalizeRetiredKey(db: DB, keyId: string, assignedSessionId: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(efiPixKeys).set({
      status: 'RETIRED', deletedAt: new Date(), retiredAt: new Date(),
    }).where(eq(efiPixKeys.id, keyId));
    if (assignedSessionId) {
      await tx.update(efiPixKeySessions).set({ status: 'CLOSED', closedAt: new Date() })
        .where(eq(efiPixKeySessions.id, assignedSessionId));
    }
  });
}

/** Solicita exclusão na Efí pras chaves EXPIRING — espelha requestDeletionForExpiringKeys
 *  (Asaas), MAS com uma diferença de arquitetura importante:
 *
 *  `EfiAddressKeysClient.delete()` (DELETE /v2/gn/evp/:chave) devolve `void` — sucesso
 *  (sem lançar) já É a confirmação de exclusão, a Efí não expõe um status intermediário
 *  tipo DELETION_REQUESTED nem um `get()` pra reconsultar depois (deliberadamente ausente,
 *  ver address-keys.ts). Por isso, ao contrário do Asaas (que pode devolver
 *  DELETION_REQUESTED e exigir polling posterior via `pollDeletingKeys`/`get()`), aqui uma
 *  chamada bem-sucedida já finaliza a chave direto em RETIRED/CLOSED (via
 *  finalizeRetiredKey) — não existe um estado DELETION_REQUESTED alcançável neste fluxo.
 *  Se o DELETE falhar (rede/erro da Efí), a chave permanece EXPIRING e a próxima
 *  execução do cron tenta de novo — mesmo espírito de retry do Asaas. Não há
 *  equivalente de `canBeDeleted` no schema efi_pix_keys (a Efí não expõe essa flag na
 *  criação) — toda chave EXPIRING é elegível pra exclusão. */
export async function requestDeletionForExpiringKeys(
  db: DB, efi: EfiAddressKeysClient,
): Promise<{ requested: number; deniedRetry: number }> {
  const rows = await db.select().from(efiPixKeys).where(eq(efiPixKeys.status, 'EXPIRING'));
  let requested = 0;

  for (const row of rows) {
    if (!row.providerKeyId) continue;
    try {
      await efi.delete(row.providerKeyId);
      await db.update(efiPixKeys).set({
        deletionRequestedAt: new Date(),
        deleteAttempts: row.deleteAttempts + 1,
      }).where(eq(efiPixKeys.id, row.id));
      await finalizeRetiredKey(db, row.id, row.assignedSessionId);
      requested += 1;
    } catch (err) {
      console.error('[efi-pix-key-expiration] falha ao solicitar exclusão', row.id, err);
      await db.update(efiPixKeys).set({
        deleteAttempts: row.deleteAttempts + 1,
        lastError: err instanceof Error ? err.message.slice(0, 500) : String(err),
      }).where(eq(efiPixKeys.id, row.id));
    }
  }
  // deniedRetry sempre 0: sem canBeDeleted no schema efi_pix_keys (Efí não expõe essa
  // flag), nenhuma chave EXPIRING é pulada por esse motivo — mantido no retorno só por
  // paridade de forma com requestDeletionForExpiringKeys (Asaas).
  return { requested, deniedRetry: 0 };
}

/** Mesma lógica de requestDeletionForExpiringKeys, mas por lista arbitrária de ids (uso
 *  admin — "deletar chaves cadastradas" via painel). Espelha requestDeletionForKeys
 *  (Asaas). Chaves já DELETED/RETIRED são ignoradas. Chaves ASSIGNED são incluídas de
 *  propósito: ação explícita do admin. */
export async function requestDeletionForKeys(
  db: DB, efi: EfiAddressKeysClient, ids: string[],
): Promise<{ requested: number; skipped: number; failed: number }> {
  if (ids.length === 0) return { requested: 0, skipped: 0, failed: 0 };
  const rows = await db.select().from(efiPixKeys).where(inArray(efiPixKeys.id, ids));
  let requested = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    if (row.status === 'DELETED' || row.status === 'RETIRED') { skipped += 1; continue; }
    if (!row.providerKeyId) { skipped += 1; continue; }
    try {
      await efi.delete(row.providerKeyId);
      await db.update(efiPixKeys).set({
        deletionRequestedAt: new Date(),
        deleteAttempts: row.deleteAttempts + 1,
      }).where(eq(efiPixKeys.id, row.id));
      await finalizeRetiredKey(db, row.id, row.assignedSessionId);
      requested += 1;
    } catch (err) {
      console.error('[efi-pix-key-expiration] falha ao solicitar exclusão (admin)', row.id, err);
      await db.update(efiPixKeys).set({
        deleteAttempts: row.deleteAttempts + 1,
        lastError: err instanceof Error ? err.message.slice(0, 500) : String(err),
      }).where(eq(efiPixKeys.id, row.id));
      failed += 1;
    }
  }
  return { requested, skipped, failed };
}

export interface PollDeletingOpts {
  deletionTimeoutSeconds: number;
}

/** Espelha pollDeletingKeys (Asaas) por paridade de pipeline do cron, MAS na prática é
 *  inalcançável em condições normais: requestDeletionForExpiringKeys/requestDeletionForKeys
 *  acima já finalizam a chave (RETIRED/CLOSED) na MESMA chamada que confirma o DELETE —
 *  nunca deixam uma chave presa em DELETION_REQUESTED esperando confirmação posterior
 *  (a Efí não expõe get() pra reconsultar, ver comentário em requestDeletionForExpiringKeys).
 *  Esta função só existe como rede de segurança: se por algum motivo uma chave ficar
 *  presa em DELETION_REQUESTED além do timeout (ex.: processo derrubado entre o DELETE
 *  confirmado e o finalizeRetiredKey), loga pra escalar manualmente — não tenta
 *  reconsultar a Efí (não há como). */
export async function pollDeletingKeys(
  db: DB, _efi: EfiAddressKeysClient, opts: PollDeletingOpts = EFI_PIX_KEY_CONFIG,
): Promise<{ retired: number; timedOut: number }> {
  const rows = await db.select().from(efiPixKeys).where(eq(efiPixKeys.status, 'DELETION_REQUESTED'));
  let timedOut = 0;

  for (const row of rows) {
    const ageSeconds = row.deletionRequestedAt ? (Date.now() - row.deletionRequestedAt.getTime()) / 1000 : 0;
    if (ageSeconds > opts.deletionTimeoutSeconds) {
      console.error(`[efi-pix-key-expiration] chave ${row.id} presa em DELETION_REQUESTED há mais de ${opts.deletionTimeoutSeconds}s sem finalizar — escalar manualmente (client Efí não expõe get() pra reconsultar)`);
      timedOut += 1;
    }
  }
  return { retired: 0, timedOut };
}
