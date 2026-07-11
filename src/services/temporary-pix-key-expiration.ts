import { and, eq, lte, sql } from 'drizzle-orm';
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
    const moved = await db.update(temporaryPixSessions)
      .set({ status: 'CLOSING', closeReason: 'TTL_EXPIRED' })
      .where(and(eq(temporaryPixSessions.id, session.id), eq(temporaryPixSessions.status, 'ACTIVE')))
      .returning();
    if (moved.length === 0) continue;

    await db.update(temporaryPixKeys)
      .set({ status: 'EXPIRING' })
      .where(and(eq(temporaryPixKeys.id, session.temporaryPixKeyId), eq(temporaryPixKeys.status, 'ASSIGNED')));
    expired += 1;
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

export interface PollDeletingOpts {
  deletionTimeoutSeconds: number;
}

/** Consulta chaves em DELETION_REQUESTED até a Asaas confirmar DELETED (spec §3.3, §9.2):
 *  a exclusão nunca é considerada concluída só porque o DELETE foi aceito. Ao confirmar,
 *  aposenta a chave (RETIRED) e fecha a sessão associada (CLOSED). */
export async function pollDeletingKeys(
  db: DB, asaas: AsaasAddressKeysClient, opts: PollDeletingOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ retired: number; timedOut: number }> {
  const rows = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.status, 'DELETION_REQUESTED'));
  let retired = 0;
  let timedOut = 0;

  for (const row of rows) {
    if (!row.providerKeyId) continue;
    try {
      const providerKey = await asaas.get(row.providerKeyId);
      if (providerKey.status === 'DELETED') {
        await db.transaction(async (tx) => {
          await tx.update(temporaryPixKeys).set({
            status: 'RETIRED', providerStatus: 'DELETED', deletedAt: new Date(), retiredAt: new Date(),
          }).where(eq(temporaryPixKeys.id, row.id));
          if (row.assignedSessionId) {
            await tx.update(temporaryPixSessions).set({ status: 'CLOSED', closedAt: new Date() })
              .where(eq(temporaryPixSessions.id, row.assignedSessionId));
          }
        });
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
