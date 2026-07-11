import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeys, temporaryPixSessions, type TemporaryPixKey, type TemporaryPixSession } from '@/db/schema';
import { DomainError } from '@/lib/errors';

export interface ReservedTemporaryPixKey {
  session: TemporaryPixSession;
  key: TemporaryPixKey;
}

/** Reserva atômica de uma chave AVAILABLE + criação da sessão (spec §7.3). Idempotente:
 *  se o usuário já tem sessão ACTIVE, retorna ela em vez de reservar outra chave — evita
 *  que duplo-clique no botão "gerar" tente violar o índice único de sessão ativa por usuário.
 *
 *  A reserva em si usa 1 UPDATE atômico com subquery `FOR UPDATE SKIP LOCKED`: sem lock
 *  distribuído no repo, esse é o padrão já usado pra concorrência (ver ledger.ts). */
export async function reserveTemporaryPixKey(
  db: DB, userId: string, ttlSeconds: number,
): Promise<ReservedTemporaryPixKey> {
  const existing = await getCurrentTemporaryPixSession(db, userId);
  if (existing) return existing;

  try {
    return await db.transaction(async (tx) => {
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      // expiresAt vai como ISO string: o postgres-js não serializa Date em queries raw
      // (db.execute -> sql.unsafe), estoura ERR_INVALID_ARG_TYPE. O query builder tipado
      // serializa sozinho, mas aqui a query é raw por causa do FOR UPDATE SKIP LOCKED.
      const claimed = await tx.execute(sql`
        UPDATE temporary_pix_keys
        SET status = 'ASSIGNED', assigned_user_id = ${userId}, assigned_at = now(), expires_at = ${expiresAt.toISOString()}
        WHERE id = (
          SELECT id FROM temporary_pix_keys
          WHERE status = 'AVAILABLE'
          ORDER BY activated_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING *
      `) as unknown as Array<Record<string, unknown>>;

      if (claimed.length === 0) {
        throw new DomainError('Nenhuma chave temporária está disponível no momento.', 'TEMP_PIX_KEY_CAPACITY_UNAVAILABLE');
      }
      const keyId = String(claimed[0].id);

      const [session] = await tx.insert(temporaryPixSessions).values({
        userId, temporaryPixKeyId: keyId, status: 'ACTIVE',
        startsAt: new Date(), expiresAt,
      }).returning();

      await tx.update(temporaryPixKeys).set({ assignedSessionId: session.id }).where(eq(temporaryPixKeys.id, keyId));

      const [key] = await tx.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, keyId));
      return { session, key };
    });
  } catch (err) {
    // Race com outro reserveTemporaryPixKey concorrente pro MESMO usuário: o check
    // "fast-path" acima (getCurrentTemporaryPixSession) não pega chamadas verdadeiramente
    // simultâneas, então as duas podem entrar na transação e tentar criar sessão ACTIVE.
    // O índice único uniq_active_temp_pix_session_per_user deixa só uma comitar; a
    // perdedora cai aqui com unique_violation (23505) — em vez de propagar o erro cru do
    // driver, busca de novo a sessão vencedora e retorna ela, igual ao fast-path faria
    // se tivesse enxergado a sessão a tempo.
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      const winner = await getCurrentTemporaryPixSession(db, userId);
      if (winner) return winner;
    }
    throw err;
  }
}

export async function getCurrentTemporaryPixSession(db: DB, userId: string): Promise<ReservedTemporaryPixKey | null> {
  const [session] = await db.select().from(temporaryPixSessions)
    .where(and(eq(temporaryPixSessions.userId, userId), eq(temporaryPixSessions.status, 'ACTIVE')));
  if (!session) return null;
  const [key] = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, session.temporaryPixKeyId));
  return { session, key };
}

/** Encerramento antecipado (spec §7.6): só o dono da sessão pode encerrar. Move sessão
 *  ACTIVE -> CLOSING e chave ASSIGNED -> EXPIRING; a exclusão de fato roda no scheduler
 *  (Task 6), igual à expiração natural por TTL. */
export async function closeTemporaryPixSession(
  db: DB, args: { sessionId: string; userId: string; reason: string },
): Promise<{ closed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(temporaryPixSessions)
      .set({ status: 'CLOSING', closeReason: args.reason })
      .where(and(
        eq(temporaryPixSessions.id, args.sessionId),
        eq(temporaryPixSessions.userId, args.userId),
        eq(temporaryPixSessions.status, 'ACTIVE'),
      ))
      .returning();
    if (moved.length === 0) return { closed: false };

    await tx.update(temporaryPixKeys)
      .set({ status: 'EXPIRING' })
      .where(and(eq(temporaryPixKeys.id, moved[0].temporaryPixKeyId), eq(temporaryPixKeys.status, 'ASSIGNED')));

    return { closed: true };
  });
}
