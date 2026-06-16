import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { securityKeys } from '@/db/schema';
import { hashPassword, verifyPassword } from '@/services/auth';
import { DomainError, SecurityKeyError, SecurityKeyLockedError } from '@/lib/errors';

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

/** Define ou troca a chave de segurança. SEGURANÇA: se já existe uma chave, exige a chave
 *  atual correta antes de gravar a nova — impede que uma sessão sequestrada redefina o PIN
 *  e contorne o segundo fator das transferências. No primeiro cadastro, pinAtual não é exigido. */
export async function changeSecurityKey(db: DB, userId: string, args: { pin: string; pinAtual?: string }): Promise<void> {
  const [existing] = await db.select({ userId: securityKeys.userId }).from(securityKeys).where(eq(securityKeys.userId, userId));
  if (existing) {
    if (!args.pinAtual) throw new DomainError('informe a chave de segurança atual', 'CURRENT_KEY_REQUIRED');
    const ok = await verifySecurityKey(db, userId, args.pinAtual);
    if (!ok) throw new SecurityKeyError();
  }
  await setSecurityKey(db, userId, args.pin);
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
