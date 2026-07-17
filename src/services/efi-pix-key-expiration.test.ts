import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  expireDueSessions, requestDeletionForExpiringKeys, requestDeletionForKeys, pollDeletingKeys,
} from '@/services/efi-pix-key-expiration';
import { efiPixKeys, efiPixKeySessions } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { EfiAddressKeysClient } from '@/lib/payments/efi/address-keys';

function createMockEfiAddressKeys(): EfiAddressKeysClient {
  return {
    async create() { return { key: 'evp-mock' }; },
    async delete() { /* sucesso — no-op */ },
  };
}

let seedCounter = 0;
async function seedAssignedSession(userId: string, expired: boolean) {
  seedCounter += 1;
  const [key] = await testDb.insert(efiPixKeys).values({
    providerKeyId: `evp-${seedCounter}`, status: 'ASSIGNED', assignedUserId: userId,
    activatedAt: new Date(), assignedAt: new Date(),
    expiresAt: expired ? new Date(Date.now() - 60_000) : new Date(Date.now() + 60_000),
  }).returning();
  const [session] = await testDb.insert(efiPixKeySessions).values({
    userId, efiPixKeyId: key.id, status: 'ACTIVE',
    startsAt: new Date(), expiresAt: key.expiresAt!,
  }).returning();
  await testDb.update(efiPixKeys).set({ assignedSessionId: session.id }).where(eq(efiPixKeys.id, key.id));
  return { key, session };
}

describe('efi-pix-key-expiration', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('expireDueSessions move sessão vencida ACTIVE->CLOSING e chave ASSIGNED->EXPIRING', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    const r = await expireDueSessions(testDb);
    expect(r).toEqual({ expired: 1 });
    const [s] = await testDb.select().from(efiPixKeySessions).where(eq(efiPixKeySessions.id, session.id));
    const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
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

  it('requestDeletionForExpiringKeys chama delete na Efí e finaliza direto em RETIRED/CLOSED (sem estado intermediário — client não tem get())', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    const efi = createMockEfiAddressKeys();

    const r = await requestDeletionForExpiringKeys(testDb, efi);
    expect(r.requested).toBe(1);
    const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
    const [s] = await testDb.select().from(efiPixKeySessions).where(eq(efiPixKeySessions.id, session.id));
    // Diferente do Asaas (que pode ficar em DELETION_REQUESTED aguardando poll): a Efí
    // confirma a exclusão de forma síncrona, então já finaliza aqui.
    expect(k.status).toBe('RETIRED');
    expect(k.deletionRequestedAt).not.toBeNull();
    expect(k.retiredAt).not.toBeNull();
    expect(s.status).toBe('CLOSED');
  });

  it('requestDeletionForExpiringKeys preserva a chave (retry no próximo tick) se a Efí falhar', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    const efi = createMockEfiAddressKeys();
    efi.delete = async () => { throw new Error('efi: chave não encontrada'); };

    const r = await requestDeletionForExpiringKeys(testDb, efi);
    expect(r).toEqual({ requested: 0, deniedRetry: 0 });
    const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
    expect(k.status).toBe('EXPIRING');
    expect(k.lastError).toMatch(/não encontrada/);
    expect(k.deleteAttempts).toBe(1);
  });

  describe('requestDeletionForKeys (ação admin — lista arbitrária de ids)', () => {
    it('solicita exclusão de uma chave ASSIGNED (admin pode forçar, fora do ciclo automático)', async () => {
      const { user } = await createUser();
      const { key } = await seedAssignedSession(user.id, false); // não expirada — só ASSIGNED
      const efi = createMockEfiAddressKeys();

      const r = await requestDeletionForKeys(testDb, efi, [key.id]);
      expect(r).toEqual({ requested: 1, skipped: 0, failed: 0 });

      const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
      expect(k.status).toBe('RETIRED');
    });

    it('ignora (skipped) chaves já DELETED/RETIRED, sem chamar a Efí', async () => {
      const [key] = await testDb.insert(efiPixKeys).values({
        providerKeyId: 'addr_retired', status: 'RETIRED',
      }).returning();
      const efi = createMockEfiAddressKeys();
      let called = false;
      efi.delete = async () => { called = true; };

      const r = await requestDeletionForKeys(testDb, efi, [key.id]);
      expect(r).toEqual({ requested: 0, skipped: 1, failed: 0 });
      expect(called).toBe(false);
    });

    it('registra failed e preserva a chave quando a Efí recusa (não trava as outras)', async () => {
      const [ok] = await testDb.insert(efiPixKeys).values({
        providerKeyId: 'addr_ok', status: 'EXPIRING',
      }).returning();
      const [bad] = await testDb.insert(efiPixKeys).values({
        providerKeyId: 'addr_bad', status: 'EXPIRING',
      }).returning();

      const efi = createMockEfiAddressKeys();
      efi.delete = async (id: string) => {
        if (id === 'addr_bad') throw new Error('efi: chave inexistente');
      };

      const r = await requestDeletionForKeys(testDb, efi, [ok.id, bad.id]);
      expect(r).toEqual({ requested: 1, skipped: 0, failed: 1 });

      const [okRow] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, ok.id));
      const [badRow] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, bad.id));
      expect(okRow.status).toBe('RETIRED');
      expect(badRow.status).toBe('EXPIRING');
      expect(badRow.lastError).toMatch(/inexistente/);
    });

    it('retorna zeros pra lista vazia sem tocar o banco', async () => {
      const efi = createMockEfiAddressKeys();
      const r = await requestDeletionForKeys(testDb, efi, []);
      expect(r).toEqual({ requested: 0, skipped: 0, failed: 0 });
    });
  });

  it('pollDeletingKeys nunca encontra linhas em DELETION_REQUESTED em condições normais (requestDeletionForExpiringKeys já finaliza direto)', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    const efi = createMockEfiAddressKeys();
    await requestDeletionForExpiringKeys(testDb, efi);

    const r = await pollDeletingKeys(testDb, efi);
    expect(r).toEqual({ retired: 0, timedOut: 0 });
    const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
    expect(k.status).toBe('RETIRED'); // já tinha sido finalizada por requestDeletionForExpiringKeys
  });

  it('pollDeletingKeys loga timeout (sem finalizar) pra uma chave presa artificialmente em DELETION_REQUESTED', async () => {
    const old = new Date(Date.now() - 999_000);
    const [key] = await testDb.insert(efiPixKeys).values({
      providerKeyId: 'stuck-1', status: 'DELETION_REQUESTED', deletionRequestedAt: old,
    }).returning();
    const efi = createMockEfiAddressKeys();

    const r = await pollDeletingKeys(testDb, efi, { deletionTimeoutSeconds: 600 });
    expect(r).toEqual({ retired: 0, timedOut: 1 });
    const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
    expect(k.status).toBe('DELETION_REQUESTED'); // não finaliza sozinho — client não tem get() pra confirmar
  });

  it('pipeline completo (expireDueSessions -> requestDeletionForExpiringKeys) chega em RETIRED/CLOSED sem precisar de pollDeletingKeys', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    const efi = createMockEfiAddressKeys();

    const expireResult = await expireDueSessions(testDb);
    expect(expireResult).toEqual({ expired: 1 });

    const deleteResult = await requestDeletionForExpiringKeys(testDb, efi);
    expect(deleteResult).toEqual({ requested: 1, deniedRetry: 0 });

    const [k] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, key.id));
    const [s] = await testDb.select().from(efiPixKeySessions).where(eq(efiPixKeySessions.id, session.id));
    expect(k.status).toBe('RETIRED');
    expect(k.deletedAt).not.toBeNull();
    expect(k.retiredAt).not.toBeNull();
    expect(s.status).toBe('CLOSED');
    expect(s.closedAt).not.toBeNull();
  });

  it('nunca apaga/finaliza uma chave que ainda tem sessão ACTIVE de outro usuário (só EXPIRING é elegível ao ciclo automático)', async () => {
    // Sessão de outro usuário, ainda dentro da janela (ACTIVE, chave ASSIGNED) — nunca
    // passou por expireDueSessions/closeEfiPixKeySession, então nunca vira EXPIRING. O
    // ciclo automático (requestDeletionForExpiringKeys) só olha status='EXPIRING' — a
    // própria query já garante isolamento; este teste confirma que a chave ACTIVE some
    // do universo de exclusão automática mesmo se outra chave EXPIRING existir junto.
    const { user: victim } = await createUser();
    const { key: victimKey, session: victimSession } = await seedAssignedSession(victim.id, false);

    const { user: other } = await createUser();
    const { key: otherKey } = await seedAssignedSession(other.id, true);
    await expireDueSessions(testDb); // só a sessão expirada (other) vira EXPIRING

    const efi = createMockEfiAddressKeys();
    const r = await requestDeletionForExpiringKeys(testDb, efi);
    expect(r.requested).toBe(1);

    const [victimAfter] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, victimKey.id));
    const [victimSessionAfter] = await testDb.select().from(efiPixKeySessions).where(eq(efiPixKeySessions.id, victimSession.id));
    const [otherAfter] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, otherKey.id));

    expect(victimAfter.status).toBe('ASSIGNED'); // intocada
    expect(victimSessionAfter.status).toBe('ACTIVE'); // intocada
    expect(otherAfter.status).toBe('RETIRED'); // só esta foi excluída
  });
});
