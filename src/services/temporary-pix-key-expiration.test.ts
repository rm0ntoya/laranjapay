import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  expireDueSessions, requestDeletionForExpiringKeys, requestDeletionForKeys, pollDeletingKeys,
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

  it('requestDeletionForExpiringKeys chama delete na Asaas e move pra DELETED (mock confirma síncrono)', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    const asaas = createMockAsaasAddressKeys();
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: true }).where(eq(temporaryPixKeys.id, key.id));

    const r = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(r.requested).toBe(1);
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    // O mock padrão (createMockAsaasAddressKeys) sempre responde {status:'DELETED'} de forma
    // síncrona no próprio delete() — esse é o "fast path" real que Bug 1 deixava preso pra
    // sempre por pollDeletingKeys nunca olhar status='DELETED'. Fixar a asserção exata (em
    // vez de aceitar DELETION_REQUESTED ou DELETED) é o que garante que esse caminho seja
    // coberto pelos testes.
    expect(k.status).toBe('DELETED');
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

  describe('requestDeletionForKeys (ação admin — lista arbitrária de ids)', () => {
    it('solicita exclusão de uma chave ASSIGNED (admin pode forçar, fora do ciclo automático)', async () => {
      const { user } = await createUser();
      const { key } = await seedAssignedSession(user.id, false); // não expirada — só ASSIGNED
      const asaas = createMockAsaasAddressKeys();

      const r = await requestDeletionForKeys(testDb, asaas, [key.id]);
      expect(r).toEqual({ requested: 1, skipped: 0, failed: 0 });

      const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
      expect(k.status).toBe('DELETED');
    });

    it('ignora (skipped) chaves já DELETED/RETIRED, sem chamar a Asaas', async () => {
      const [key] = await testDb.insert(temporaryPixKeys).values({
        providerKeyId: 'addr_retired', pixKey: 'evp-retired', status: 'RETIRED',
      }).returning();
      const asaas = createMockAsaasAddressKeys();
      let called = false;
      asaas.delete = async () => { called = true; return { status: 'DELETED' }; };

      const r = await requestDeletionForKeys(testDb, asaas, [key.id]);
      expect(r).toEqual({ requested: 0, skipped: 1, failed: 0 });
      expect(called).toBe(false);
    });

    it('registra failed e preserva a chave quando a Asaas recusa (não trava as outras)', async () => {
      const [ok] = await testDb.insert(temporaryPixKeys).values({
        providerKeyId: 'addr_ok', pixKey: 'evp-ok', status: 'EXPIRING',
      }).returning();
      const [bad] = await testDb.insert(temporaryPixKeys).values({
        providerKeyId: 'addr_bad', pixKey: 'evp-bad', status: 'EXPIRING',
      }).returning();

      const asaas = createMockAsaasAddressKeys();
      asaas.delete = async (id: string) => {
        if (id === 'addr_bad') throw new Error('asaas: autorização crítica habilitada');
        return { status: 'DELETED' };
      };

      const r = await requestDeletionForKeys(testDb, asaas, [ok.id, bad.id]);
      expect(r).toEqual({ requested: 1, skipped: 0, failed: 1 });

      const [okRow] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, ok.id));
      const [badRow] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, bad.id));
      expect(okRow.status).toBe('DELETED');
      expect(badRow.status).toBe('EXPIRING');
      expect(badRow.lastErrorMessage).toMatch(/autorização crítica/);
    });

    it('retorna zeros pra lista vazia sem tocar o banco', async () => {
      const asaas = createMockAsaasAddressKeys();
      const r = await requestDeletionForKeys(testDb, asaas, []);
      expect(r).toEqual({ requested: 0, skipped: 0, failed: 0 });
    });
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

  it('pipeline completo (expireDueSessions -> requestDeletionForExpiringKeys -> pollDeletingKeys) contra o mock padrão chega em RETIRED/CLOSED', async () => {
    // Regressão do Bug 1: o mock padrão (createMockAsaasAddressKeys) sempre responde
    // {status:'DELETED'} de forma síncrona já no delete() — nunca DELETION_REQUESTED. Contra
    // o código antigo, requestDeletionForExpiringKeys gravava status local 'DELETED' e
    // pollDeletingKeys só consultava linhas com status='DELETION_REQUESTED', então essa chave
    // ficava invisível pra sempre: nunca chegava a RETIRED, a sessão nunca fechava (ficava
    // presa em CLOSING). Esse teste roda o pipeline real, sem forçar status via UPDATE cru,
    // exatamente pra pegar esse caminho.
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    const asaas = createMockAsaasAddressKeys();
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: true }).where(eq(temporaryPixKeys.id, key.id));

    const expireResult = await expireDueSessions(testDb);
    expect(expireResult).toEqual({ expired: 1 });

    const deleteResult = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(deleteResult).toEqual({ requested: 1, deniedRetry: 0 });

    const [afterDelete] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(afterDelete.status).toBe('DELETED');

    const pollResult = await pollDeletingKeys(testDb, asaas);
    expect(pollResult).toEqual({ retired: 1, timedOut: 0 });

    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    const [s] = await testDb.select().from(temporaryPixSessions).where(eq(temporaryPixSessions.id, session.id));
    expect(k.status).toBe('RETIRED');
    expect(k.deletedAt).not.toBeNull();
    expect(k.retiredAt).not.toBeNull();
    expect(s.status).toBe('CLOSED');
    expect(s.closedAt).not.toBeNull();
  });
});
