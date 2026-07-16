import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

/** Status agregado do pool de chaves Pix temporárias (spec 2026-07-10), pra visão admin. */
export const getTempPixKeyPoolStatusFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { temporaryPixKeys, platformSettings } = await import('@/db/schema');
    const { count } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({ status: temporaryPixKeys.status, n: count() })
      .from(temporaryPixKeys).groupBy(temporaryPixKeys.status);

    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = r.n;

    const occupied = ['CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED']
      .reduce((acc, s) => acc + (byStatus[s] ?? 0), 0);

    const [settings] = await db.select({ v: platformSettings.tempPixKeyLastCreateAttemptAt }).from(platformSettings);

    return {
      available: byStatus.AVAILABLE ?? 0,
      occupied,
      byStatus,
      lastCreateAttemptAt: settings?.v ? settings.v.toISOString() : null,
    };
  });

/** Lista as chaves Pix temporárias cadastradas (mais recentes primeiro), pra tela admin
 *  de gestão manual. Cap de 500 — é uma tela de operação, não um relatório histórico. */
export const listTempPixKeysFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { temporaryPixKeys } = await import('@/db/schema');
    const { desc } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({
      id: temporaryPixKeys.id,
      providerKeyId: temporaryPixKeys.providerKeyId,
      pixKey: temporaryPixKeys.pixKey,
      status: temporaryPixKeys.status,
      assignedUserId: temporaryPixKeys.assignedUserId,
      createdAt: temporaryPixKeys.createdAt,
      lastErrorMessage: temporaryPixKeys.lastErrorMessage,
    }).from(temporaryPixKeys).orderBy(desc(temporaryPixKeys.createdAt)).limit(500);

    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  });

/** Solicita exclusão (na Asaas) de uma lista arbitrária de chaves — ação explícita do
 *  admin via painel. Chaves já DELETED/RETIRED são ignoradas silenciosamente. Não bloqueia
 *  chaves ASSIGNED (uso ativo): o admin pode precisar limpar chaves presas de propósito. */
export const deleteTempPixKeysFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ ids: z.array(z.string().uuid()).min(1).max(500) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
    const { requestDeletionForKeys } = await import('@/services/temporary-pix-key-expiration');
    const db = getDb();
    const asaas = await getAsaasAddressKeys();
    return requestDeletionForKeys(db, asaas, data.ids);
  });

/** Solicita exclusão de TODAS as chaves ainda não excluídas — atalho pra "deletar tudo"
 *  no painel, sem o front precisar buscar e mandar a lista completa de ids. */
export const deleteAllTempPixKeysFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
    const { requestDeletionForKeys } = await import('@/services/temporary-pix-key-expiration');
    const { temporaryPixKeys } = await import('@/db/schema');
    const { notInArray } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({ id: temporaryPixKeys.id }).from(temporaryPixKeys)
      .where(notInArray(temporaryPixKeys.status, ['DELETED', 'RETIRED']));
    const asaas = await getAsaasAddressKeys();
    return requestDeletionForKeys(db, asaas, rows.map((r) => r.id));
  });
