import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys,
} from '@/services/temporary-pix-key-expiration';
import { temporaryPixKeys, temporaryPixSessions } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { createMockAsaasAddressKeys } from '@/lib/payments/asaas/mock';

async function seedAssignedSession(userId: string, expired: boolean) {
  const [key] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: 'addr_1', pixKey: 'evp-1', status: 'ASSIGNED', assignedUserId: userId,
    activatedAt: new Date(), assignedAt: new Date(),
    expiresAt: expired ? new Date(Date.now() - 60_000) : new Date(Date.now() + 60_000),
  }).returning();
  const [session] = await testDb.insert(temporaryPixSessions).values({
    userId, temporaryPixKeyId: key.id, status: 'ACTIVE',
    startsAt: new Date(), expiresAt: key.expiresAt!,
  }).returning();
  await testDb.update(temporaryPixKeys).set({ assignedSessionId: session.id }).where(eq(temporaryPixKeys.id, key.id));
  return { key, session };
}

describe('temporary-pix-key-expiration', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('expireDueSessions move sessão vencida ACTIVE->CLOSING e chave ASSIGNED->EXPIRING', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    const r = await expireDueSessions(testDb);
    expect(r).toEqual({ expired: 1 });
    const [s] = await testDb.select().from(temporaryPixSessions).where(eq(temporaryPixSessions.id, session.id));
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(s.status).toBe('CLOSING');
    expect(s.closeReason).toBe('TTL_EXPIRED');
    expect(k.status).toBe('EXPIRING');
  });

  it('não mexe em sessão ainda dentro da janela', async () => {
    const { user } = await createUser();
    await seedAssignedSession(user.id, false);
    const r = await expireDueSessions(testDb);
    expect(r).toEqual({ expired: 0 });
  });

  it('requestDeletionForExpiringKeys chama delete na Asaas e move pra DELETION_REQUESTED (ou DELETED direto)', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    const asaas = createMockAsaasAddressKeys();
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: true }).where(eq(temporaryPixKeys.id, key.id));

    const r = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(r.requested).toBe(1);
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(['DELETION_REQUESTED', 'DELETED']).toContain(k.status);
    expect(k.deletionRequestedAt).not.toBeNull();
  });

  it('requestDeletionForExpiringKeys não chama a Asaas se canBeDeleted=false (retry, não erro)', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: false, cannotBeDeletedReason: 'PENDING_RISK_ANALYSIS' }).where(eq(temporaryPixKeys.id, key.id));

    const asaas = createMockAsaasAddressKeys();
    let called = false;
    asaas.delete = async () => { called = true; return { status: 'DELETED' }; };

    const r = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(r.deniedRetry).toBe(1);
    expect(called).toBe(false);
  });

  it('pollDeletingKeys aposenta a chave (RETIRED) e fecha a sessão (CLOSED) quando a Asaas confirma DELETED', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    await testDb.update(temporaryPixKeys).set({
      status: 'DELETION_REQUESTED', deletionRequestedAt: new Date(),
    }).where(eq(temporaryPixKeys.id, key.id));

    const asaas = createMockAsaasAddressKeys();
    asaas.get = async () => ({ id: 'addr_1', key: 'evp-1', type: 'EVP', status: 'DELETED', canBeDeleted: false, cannotBeDeletedReason: null });

    const r = await pollDeletingKeys(testDb, asaas);
    expect(r).toEqual({ retired: 1, timedOut: 0 });
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    const [s] = await testDb.select().from(temporaryPixSessions).where(eq(temporaryPixSessions.id, session.id));
    expect(k.status).toBe('RETIRED');
    expect(k.retiredAt).not.toBeNull();
    expect(s.status).toBe('CLOSED');
    expect(s.closedAt).not.toBeNull();
  });
});
