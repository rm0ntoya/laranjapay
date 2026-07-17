import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { efiPixKeys, efiPixKeySessions, type EfiPixKey, type EfiPixKeySession } from '@/db/schema';
import { DomainError } from '@/lib/errors';

export interface ReservedEfiPixKey {
  session: EfiPixKeySession;
  key: EfiPixKey;
}

/** unique_violation (23505) pode chegar cru do driver postgres-js OU embrulhado em
 *  DrizzleQueryError (código fica em err.cause.code) — os dois caminhos existem em
 *  produção (mesmo comentário do sistema Asaas equivalente). */
function isUniqueViolation(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if ((err as { code?: string }).code === '23505') return true;
  const cause = (err as { cause?: { code?: string } }).cause;
  return cause?.code === '23505';
}

/** Reserva atômica de uma chave AVAILABLE + criação da sessão — espelha
 *  reserveTemporaryPixKey (src/services/temporary-pix-key-session.ts), tabelas efi_*.
 *  Idempotente: se o usuário já tem sessão ACTIVE, retorna ela em vez de reservar outra
 *  chave — evita que duplo-clique no botão "gerar" tente violar o índice único de sessão
 *  ativa por usuário.
 *
 *  A reserva em si usa 1 UPDATE atômico com subquery `FOR UPDATE SKIP LOCKED`: sem lock
 *  distribuído no repo, esse é o padrão já usado pra concorrência (ver ledger.ts). */
export async function reserveEfiPixKey(
  db: DB, userId: string, ttlSeconds: number,
): Promise<ReservedEfiPixKey> {
  const existing = await getCurrentEfiPixKeySession(db, userId);
  if (existing) return existing;

  // Sessão anterior ainda em CLOSING conta no índice único de sessão por usuário (a chave
  // velha ainda pode receber Pix tardio enquanto a exclusão na Efí não conclui). Sem este
  // check, o INSERT abaixo estoura 23505 e viraria erro cru pro usuário.
  const [closing] = await db.select({ id: efiPixKeySessions.id }).from(efiPixKeySessions)
    .where(and(eq(efiPixKeySessions.userId, userId), eq(efiPixKeySessions.status, 'CLOSING')));
  if (closing) {
    throw new DomainError(
      'Sua chave anterior ainda está sendo encerrada. Tente novamente em alguns minutos.',
      'EFI_PIX_KEY_PREVIOUS_SESSION_CLOSING',
    );
  }

  try {
    return await db.transaction(async (tx) => {
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      // expiresAt vai como ISO string: o postgres-js não serializa Date em queries raw
      // (db.execute -> sql.unsafe), estoura ERR_INVALID_ARG_TYPE. O query builder tipado
      // serializa sozinho, mas aqui a query é raw por causa do FOR UPDATE SKIP LOCKED.
      const claimed = await tx.execute(sql`
        UPDATE efi_pix_keys
        SET status = 'ASSIGNED', assigned_user_id = ${userId}, assigned_at = now(), expires_at = ${expiresAt.toISOString()}
        WHERE id = (
          SELECT id FROM efi_pix_keys
          WHERE status = 'AVAILABLE'
          ORDER BY activated_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        RETURNING *
      `) as unknown as Array<Record<string, unknown>>;

      if (claimed.length === 0) {
        throw new DomainError('Nenhuma chave temporária está disponível no momento.', 'EFI_PIX_KEY_CAPACITY_UNAVAILABLE');
      }
      const keyId = String(claimed[0].id);

      const [session] = await tx.insert(efiPixKeySessions).values({
        userId, efiPixKeyId: keyId, status: 'ACTIVE',
        startsAt: new Date(), expiresAt,
      }).returning();

      await tx.update(efiPixKeys).set({ assignedSessionId: session.id }).where(eq(efiPixKeys.id, keyId));

      const [key] = await tx.select().from(efiPixKeys).where(eq(efiPixKeys.id, keyId));
      return { session, key };
    });
  } catch (err) {
    // Race com outro reserveEfiPixKey concorrente pro MESMO usuário: o check "fast-path"
    // acima (getCurrentEfiPixKeySession) não pega chamadas verdadeiramente simultâneas,
    // então as duas podem entrar na transação e tentar criar sessão ACTIVE. O índice único
    // uniq_active_efi_pix_session_per_user deixa só uma comitar; a perdedora cai aqui com
    // unique_violation (23505) — em vez de propagar o erro cru do driver, busca de novo a
    // sessão vencedora e retorna ela, igual ao fast-path faria se tivesse enxergado a
    // sessão a tempo.
    if (isUniqueViolation(err)) {
      const winner = await getCurrentEfiPixKeySession(db, userId);
      if (winner) return winner;
      // Perdeu a corrida pra uma sessão que já saiu de ACTIVE (ex.: cron moveu pra CLOSING
      // entre o insert e este retry) — mesma situação do check acima, mesma mensagem.
      throw new DomainError(
        'Sua chave anterior ainda está sendo encerrada. Tente novamente em alguns minutos.',
        'EFI_PIX_KEY_PREVIOUS_SESSION_CLOSING',
      );
    }
    throw err;
  }
}

export async function getCurrentEfiPixKeySession(db: DB, userId: string): Promise<ReservedEfiPixKey | null> {
  const [session] = await db.select().from(efiPixKeySessions)
    .where(and(eq(efiPixKeySessions.userId, userId), eq(efiPixKeySessions.status, 'ACTIVE')));
  if (!session) return null;
  const [key] = await db.select().from(efiPixKeys).where(eq(efiPixKeys.id, session.efiPixKeyId));
  return { session, key };
}

/** Encerramento antecipado: só o dono da sessão pode encerrar. Move sessão ACTIVE ->
 *  CLOSING e chave ASSIGNED -> EXPIRING; a exclusão de fato roda no scheduler
 *  (efi-pix-key-expiration.ts), igual à expiração natural por TTL. */
export async function closeEfiPixKeySession(
  db: DB, args: { sessionId: string; userId: string; reason: string },
): Promise<{ closed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(efiPixKeySessions)
      .set({ status: 'CLOSING', closeReason: args.reason })
      .where(and(
        eq(efiPixKeySessions.id, args.sessionId),
        eq(efiPixKeySessions.userId, args.userId),
        eq(efiPixKeySessions.status, 'ACTIVE'),
      ))
      .returning();
    if (moved.length === 0) return { closed: false };

    await tx.update(efiPixKeys)
      .set({ status: 'EXPIRING' })
      .where(and(eq(efiPixKeys.id, moved[0].efiPixKeyId), eq(efiPixKeys.status, 'ASSIGNED')));

    return { closed: true };
  });
}
