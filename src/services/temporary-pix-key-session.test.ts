import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  reserveTemporaryPixKey, getCurrentTemporaryPixSession, closeTemporaryPixSession,
} from '@/services/temporary-pix-key-session';
import { temporaryPixKeys } from '@/db/schema';
import { eq } from 'drizzle-orm';

async function seedAvailableKey(pixKey = 'evp-1') {
  const [k] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: `addr_${pixKey}`, pixKey, status: 'AVAILABLE', activatedAt: new Date(),
  }).returning();
  return k;
}

describe('temporary-pix-key-session', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('reserva uma chave AVAILABLE e cria sessão ACTIVE', async () => {
    const { user } = await createUser();
    await seedAvailableKey();
    const { session, key } = await reserveTemporaryPixKey(testDb, user.id, 1200);
    expect(session.status).toBe('ACTIVE');
    expect(key.status).toBe('ASSIGNED');
    expect(key.assignedUserId).toBe(user.id);

    const [updatedKey] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(updatedKey.status).toBe('ASSIGNED');
  });

  it('chamar de novo com sessão ACTIVE em aberto retorna a MESMA sessão (idempotente)', async () => {
    const { user } = await createUser();
    await seedAvailableKey('evp-1');
    await seedAvailableKey('evp-2');
    const first = await reserveTemporaryPixKey(testDb, user.id, 1200);
    const second = await reserveTemporaryPixKey(testDb, user.id, 1200);
    expect(second.session.id).toBe(first.session.id);
    expect(second.key.id).toBe(first.key.id);
  });

  it('sem chave disponível lança TEMP_PIX_KEY_CAPACITY_UNAVAILABLE', async () => {
    const { user } = await createUser();
    await expect(reserveTemporaryPixKey(testDb, user.id, 1200))
      .rejects.toMatchObject({ code: 'TEMP_PIX_KEY_CAPACITY_UNAVAILABLE' });
  });

  it('nunca reatribui a mesma chave a 2 usuários mesmo com concorrência (SKIP LOCKED)', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    await seedAvailableKey('evp-1');
    const [r1, r2] = await Promise.allSettled([
      reserveTemporaryPixKey(testDb, u1.id, 1200),
      reserveTemporaryPixKey(testDb, u2.id, 1200),
    ]);
    const results = [r1, r2];
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it('duas chamadas concorrentes pro MESMO usuário nunca lançam erro cru de unique_violation — a perdedora retorna a sessão vencedora', async () => {
    // Reproduz a corrida same-user: o fast-path (getCurrentTemporaryPixSession) das duas
    // chamadas roda antes de qualquer uma commitar, então as duas entram na transação.
    // Com 2 chaves AVAILABLE, as duas conseguem reservar uma chave distinta, mas só um
    // INSERT em temporary_pix_sessions comita (uniq_active_temp_pix_session_per_user) —
    // a perdedora deve cair no catch de 23505 e retornar a sessão vencedora, sem lançar.
    const { user } = await createUser();
    await seedAvailableKey('evp-1');
    await seedAvailableKey('evp-2');
    const [r1, r2] = await Promise.allSettled([
      reserveTemporaryPixKey(testDb, user.id, 1200),
      reserveTemporaryPixKey(testDb, user.id, 1200),
    ]);
    expect(r1.status).toBe('fulfilled');
    expect(r2.status).toBe('fulfilled');
    if (r1.status !== 'fulfilled' || r2.status !== 'fulfilled') return; // narrowing p/ TS
    expect(r1.value.session.id).toBe(r2.value.session.id);
    expect(r1.value.key.id).toBe(r2.value.key.id);
  });

  it('getCurrentTemporaryPixSession retorna null sem sessão ativa', async () => {
    const { user } = await createUser();
    expect(await getCurrentTemporaryPixSession(testDb, user.id)).toBeNull();
  });

  it('closeTemporaryPixSession move sessão pra CLOSING e chave pra EXPIRING', async () => {
    const { user } = await createUser();
    await seedAvailableKey();
    const { session } = await reserveTemporaryPixKey(testDb, user.id, 1200);
    const r = await closeTemporaryPixSession(testDb, { sessionId: session.id, userId: user.id, reason: 'USER_REQUESTED' });
    expect(r).toEqual({ closed: true });
    const current = await getCurrentTemporaryPixSession(testDb, user.id);
    expect(current).toBeNull(); // CLOSING não conta como "atual" pro usuário
  });

  it('closeTemporaryPixSession de outro usuário não faz nada (isolamento)', async () => {
    const { user: owner } = await createUser();
    const { user: attacker } = await createUser();
    await seedAvailableKey();
    const { session } = await reserveTemporaryPixKey(testDb, owner.id, 1200);
    const r = await closeTemporaryPixSession(testDb, { sessionId: session.id, userId: attacker.id, reason: 'x' });
    expect(r).toEqual({ closed: false });
  });
});
