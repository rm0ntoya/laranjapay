import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

/** Status agregado do pool de chaves Pix temporárias via Efí, pra visão admin — espelha
 *  getTempPixKeyPoolStatusFn (Asaas). */
export const getEfiPixKeyPoolStatusFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { efiPixKeys, platformSettings } = await import('@/db/schema');
    const { count } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({ status: efiPixKeys.status, n: count() })
      .from(efiPixKeys).groupBy(efiPixKeys.status);

    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = r.n;

    const occupied = ['CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED']
      .reduce((acc, s) => acc + (byStatus[s] ?? 0), 0);

    const [settings] = await db.select({ v: platformSettings.efiPixKeyLastCreateAttemptAt }).from(platformSettings);

    return {
      available: byStatus.AVAILABLE ?? 0,
      occupied,
      byStatus,
      lastCreateAttemptAt: settings?.v ? settings.v.toISOString() : null,
    };
  });

/** Lista as chaves Pix temporárias Efí cadastradas (mais recentes primeiro) — espelha
 *  listTempPixKeysFn (Asaas). Cap de 500 — tela de operação, não relatório histórico. */
export const listEfiPixKeysFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { efiPixKeys } = await import('@/db/schema');
    const { desc } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({
      id: efiPixKeys.id,
      providerKeyId: efiPixKeys.providerKeyId,
      status: efiPixKeys.status,
      assignedUserId: efiPixKeys.assignedUserId,
      createdAt: efiPixKeys.createdAt,
      lastError: efiPixKeys.lastError,
    }).from(efiPixKeys).orderBy(desc(efiPixKeys.createdAt)).limit(500);

    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  });

/** Solicita exclusão (na Efí) de uma lista arbitrária de chaves — ação explícita do
 *  admin via painel. Espelha deleteTempPixKeysFn (Asaas). */
export const deleteEfiPixKeysFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ ids: z.array(z.string().uuid()).min(1).max(500) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getEfiAddressKeys } = await import('@/lib/payments/instance');
    const { requestDeletionForKeys } = await import('@/services/efi-pix-key-expiration');
    const db = getDb();
    const efi = await getEfiAddressKeys();
    if (!efi) {
      const { DomainError } = await import('@/lib/errors');
      throw new DomainError('Client Efí não configurado (credenciais/certificado ausentes).', 'EFI_NOT_CONFIGURED');
    }
    return requestDeletionForKeys(db, efi, data.ids);
  });

/** Solicita exclusão de TODAS as chaves ainda não excluídas — espelha
 *  deleteAllTempPixKeysFn (Asaas). */
export const deleteAllEfiPixKeysFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getEfiAddressKeys } = await import('@/lib/payments/instance');
    const { requestDeletionForKeys } = await import('@/services/efi-pix-key-expiration');
    const { efiPixKeys } = await import('@/db/schema');
    const { notInArray } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({ id: efiPixKeys.id }).from(efiPixKeys)
      .where(notInArray(efiPixKeys.status, ['DELETED', 'RETIRED']));
    const efi = await getEfiAddressKeys();
    if (!efi) {
      const { DomainError } = await import('@/lib/errors');
      throw new DomainError('Client Efí não configurado (credenciais/certificado ausentes).', 'EFI_NOT_CONFIGURED');
    }
    return requestDeletionForKeys(db, efi, rows.map((r) => r.id));
  });
