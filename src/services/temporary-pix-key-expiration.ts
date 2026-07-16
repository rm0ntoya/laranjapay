import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeys, temporaryPixSessions } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { TEMP_PIX_KEY_CONFIG } from '@/config/temporary-pix-key';

/** Expira sessões vencidas (spec §9.1). O UPDATE condicional `WHERE status = 'ACTIVE'`
 *  serve de claim atômico: se 2 execuções de cron sobrepostas rodarem ao mesmo tempo, só
 *  uma consegue mover cada sessão (a segunda afeta 0 linhas pra essa sessão específica). */
export async function expireDueSessions(db: DB): Promise<{ expired: number }> {
  const due = await db.select().from(temporaryPixSessions)
    .where(and(eq(temporaryPixSessions.status, 'ACTIVE'), lte(temporaryPixSessions.expiresAt, new Date())));

  let expired = 0;
  for (const session of due) {
    const didExpire = await db.transaction(async (tx) => {
      const moved = await tx.update(temporaryPixSessions)
        .set({ status: 'CLOSING', closeReason: 'TTL_EXPIRED' })
        .where(and(eq(temporaryPixSessions.id, session.id), eq(temporaryPixSessions.status, 'ACTIVE')))
        .returning();
      if (moved.length === 0) return false;

      await tx.update(temporaryPixKeys)
        .set({ status: 'EXPIRING' })
        .where(and(eq(temporaryPixKeys.id, session.temporaryPixKeyId), eq(temporaryPixKeys.status, 'ASSIGNED')));
      return true;
    });
    if (didExpire) expired += 1;
  }
  return { expired };
}

/** Solicita exclusão na Asaas pras chaves EXPIRING (spec §9.2). Não trata "exclusão
 *  recusada" como erro — grava o motivo e deixa o próximo tick tentar de novo. */
export async function requestDeletionForExpiringKeys(
  db: DB, asaas: AsaasAddressKeysClient,
): Promise<{ requested: number; deniedRetry: number }> {
  const rows = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.status, 'EXPIRING'));
  let requested = 0;
  let deniedRetry = 0;

  for (const row of rows) {
    if (row.canBeDeleted === false) {
      deniedRetry += 1;
      continue;
    }
    if (!row.providerKeyId) continue;
    try {
      const result = await asaas.delete(row.providerKeyId);
      await db.update(temporaryPixKeys).set({
        status: result.status === 'DELETED' ? 'DELETED' : 'DELETION_REQUESTED',
        providerStatus: result.status,
        deletionRequestedAt: new Date(),
        deleteAttempts: row.deleteAttempts + 1,
      }).where(eq(temporaryPixKeys.id, row.id));
      requested += 1;
    } catch (err) {
      console.error('[temp-pix-key-expiration] falha ao solicitar exclusão', row.id, err);
      await db.update(temporaryPixKeys).set({
        deleteAttempts: row.deleteAttempts + 1,
        lastErrorMessage: err instanceof Error ? err.message.slice(0, 500) : String(err),
      }).where(eq(temporaryPixKeys.id, row.id));
    }
  }
  return { requested, deniedRetry };
}

/** Mesma lógica de requestDeletionForExpiringKeys, mas por lista arbitrária de ids (uso
 *  admin — "deletar chaves cadastradas" via painel, não pelo ciclo natural EXPIRING).
 *  Chaves já DELETED/RETIRED são ignoradas (nada a fazer). Chaves ASSIGNED são incluídas
 *  de propósito: é uma ação explícita do admin, não o ciclo automático — a sessão associada
 *  (se houver) só fecha depois, quando pollDeletingKeys confirmar a exclusão na Asaas. */
export async function requestDeletionForKeys(
  db: DB, asaas: AsaasAddressKeysClient, ids: string[],
): Promise<{ requested: number; skipped: number; failed: number }> {
  if (ids.length === 0) return { requested: 0, skipped: 0, failed: 0 };
  const rows = await db.select().from(temporaryPixKeys).where(inArray(temporaryPixKeys.id, ids));
  let requested = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    if (row.status === 'DELETED' || row.status === 'RETIRED') { skipped += 1; continue; }
    if (!row.providerKeyId) { skipped += 1; continue; }
    try {
      const result = await asaas.delete(row.providerKeyId);
      await db.update(temporaryPixKeys).set({
        status: result.status === 'DELETED' ? 'DELETED' : 'DELETION_REQUESTED',
        providerStatus: result.status,
        deletionRequestedAt: new Date(),
        deleteAttempts: row.deleteAttempts + 1,
      }).where(eq(temporaryPixKeys.id, row.id));
      requested += 1;
    } catch (err) {
      console.error('[temp-pix-key-expiration] falha ao solicitar exclusão (admin)', row.id, err);
      await db.update(temporaryPixKeys).set({
        deleteAttempts: row.deleteAttempts + 1,
        lastErrorMessage: err instanceof Error ? err.message.slice(0, 500) : String(err),
      }).where(eq(temporaryPixKeys.id, row.id));
      failed += 1;
    }
  }
  return { requested, skipped, failed };
}

export interface PollDeletingOpts {
  deletionTimeoutSeconds: number;
}

/** Transição final compartilhada: aposenta a chave (RETIRED) e fecha a sessão associada
 *  (CLOSED). Usada tanto pra chave confirmada agora via poll (DELETION_REQUESTED->DELETED)
 *  quanto pra chave que já chegou local em DELETED pelo "fast path" da Asaas (delete()
 *  respondendo DELETED de forma síncrona em requestDeletionForExpiringKeys) — nos dois
 *  casos a exclusão já está confirmada, então a transição é idêntica. */
async function finalizeRetiredKey(db: DB, keyId: string, assignedSessionId: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(temporaryPixKeys).set({
      status: 'RETIRED', providerStatus: 'DELETED', deletedAt: new Date(), retiredAt: new Date(),
    }).where(eq(temporaryPixKeys.id, keyId));
    if (assignedSessionId) {
      await tx.update(temporaryPixSessions).set({ status: 'CLOSED', closedAt: new Date() })
        .where(eq(temporaryPixSessions.id, assignedSessionId));
    }
  });
}

/** Consulta chaves em DELETION_REQUESTED até a Asaas confirmar DELETED (spec §3.3, §9.2):
 *  a exclusão nunca é considerada concluída só porque o DELETE foi aceito. Também recolhe
 *  chaves já em DELETED local (fast path de requestDeletionForExpiringKeys, quando a Asaas
 *  já responde DELETED síncrono no próprio DELETE) — sem isso, essas chaves ficam invisíveis
 *  pra esse poller pra sempre e nunca chegam a RETIRED nem fecham a sessão associada. Pra
 *  essas, a confirmação já existe: não precisa reconsultar a Asaas, só finaliza. */
export async function pollDeletingKeys(
  db: DB, asaas: AsaasAddressKeysClient, opts: PollDeletingOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ retired: number; timedOut: number }> {
  const rows = await db.select().from(temporaryPixKeys)
    .where(inArray(temporaryPixKeys.status, ['DELETION_REQUESTED', 'DELETED']));
  let retired = 0;
  let timedOut = 0;

  for (const row of rows) {
    if (row.status === 'DELETED') {
      await finalizeRetiredKey(db, row.id, row.assignedSessionId);
      retired += 1;
      continue;
    }
    if (!row.providerKeyId) continue;
    try {
      const providerKey = await asaas.get(row.providerKeyId);
      if (providerKey.status === 'DELETED') {
        await finalizeRetiredKey(db, row.id, row.assignedSessionId);
        retired += 1;
        continue;
      }
      const ageSeconds = row.deletionRequestedAt ? (Date.now() - row.deletionRequestedAt.getTime()) / 1000 : 0;
      if (ageSeconds > opts.deletionTimeoutSeconds) {
        console.error(`[temp-pix-key-expiration] chave ${row.id} presa em exclusão há mais de ${opts.deletionTimeoutSeconds}s — escalar ao Asaas`);
        timedOut += 1;
      }
    } catch (err) {
      console.error('[temp-pix-key-expiration] falha ao consultar chave em exclusão', row.id, err);
    }
  }
  return { retired, timedOut };
}
