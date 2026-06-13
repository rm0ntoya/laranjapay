import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { securityKeys } from '@/src/db/schema';
import { hashPassword, verifyPassword } from '@/src/services/auth';
import { DomainError, SecurityKeyLockedError } from '@/src/lib/errors';

export const MAX_KEY_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const TRIVIAL = new Set(['000000','111111','222222','333333','444444','555555','666666','777777','888888','999999','123456','654321','012345']);

function assertValidKey(key: string) {
  if (!/^\d{6}$/.test(key)) throw new DomainError('chave deve ter 6 dígitos', 'INVALID_KEY_FORMAT');
  if (TRIVIAL.has(key)) throw new DomainError('chave muito fraca', 'WEAK_KEY');
}

/** Define/atualiza a chave de segurança (PIN de 6 dígitos), armazenada como hash Argon2id. */
export async function setSecurityKey(db: DB, userId: string, key: string): Promise<void> {
  assertValidKey(key);
  const keyHash = await hashPassword(key);
  await db.insert(securityKeys)
    .values({ userId, keyHash, failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
    .onConflictDoUpdate({ target: securityKeys.userId, set: { keyHash, failedAttempts: 0, lockedUntil: null, updatedAt: new Date() } });
}

/** Verifica a chave. Conta tentativas; bloqueia por LOCK_MINUTES após MAX. Zera no sucesso.
 *  Lança SecurityKeyLockedError quando bloqueada. */
export async function verifySecurityKey(db: DB, userId: string, key: string): Promise<boolean> {
  const [row] = await db.select().from(securityKeys).where(eq(securityKeys.userId, userId));
  if (!row) throw new DomainError('chave de segurança não configurada', 'KEY_NOT_SET');

  if (row.lockedUntil && row.lockedUntil > new Date()) throw new SecurityKeyLockedError();

  const ok = await verifyPassword(row.keyHash, key);
  if (ok) {
    await db.update(securityKeys).set({ failedAttempts: 0, lockedUntil: null }).where(eq(securityKeys.userId, userId));
    return true;
  }
  const attempts = row.failedAttempts + 1;
  const lockedUntil = attempts >= MAX_KEY_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;
  await db.update(securityKeys).set({ failedAttempts: attempts, lockedUntil }).where(eq(securityKeys.userId, userId));
  return false;
}
