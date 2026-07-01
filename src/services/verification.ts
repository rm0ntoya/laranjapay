import { createHash } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { verificationCodes, users } from '@/db/schema';

const TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function genCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

type Kind = 'email_verify' | 'password_reset';

export async function issueCode(db: DB, userId: string, kind: Kind): Promise<string> {
  await db.update(verificationCodes)
    .set({ consumedAt: new Date() })
    .where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.kind, kind), isNull(verificationCodes.consumedAt)));
  const code = genCode();
  await db.insert(verificationCodes).values({
    userId, kind, codeHash: hashCode(code), expiresAt: new Date(Date.now() + TTL_MS),
  });
  return code;
}

export async function checkCode(db: DB, userId: string, kind: Kind, code: string): Promise<boolean> {
  const [row] = await db.select().from(verificationCodes)
    .where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.kind, kind), isNull(verificationCodes.consumedAt)))
    .orderBy(desc(verificationCodes.createdAt));
  if (!row) return false;
  if (row.expiresAt.getTime() < Date.now()) return false;
  if (row.attempts >= MAX_ATTEMPTS) return false;
  await db.update(verificationCodes).set({ attempts: row.attempts + 1 }).where(eq(verificationCodes.id, row.id));
  if (row.attempts + 1 > MAX_ATTEMPTS) return false;
  if (hashCode(code) !== row.codeHash) return false;
  await db.update(verificationCodes).set({ consumedAt: new Date() }).where(eq(verificationCodes.id, row.id));
  return true;
}

export async function requestEmailCode(db: DB, userId: string): Promise<{ code: string }> {
  return { code: await issueCode(db, userId, 'email_verify') };
}

export async function confirmEmailCode(db: DB, userId: string, code: string): Promise<{ ok: boolean }> {
  const ok = await checkCode(db, userId, 'email_verify', code);
  if (ok) {
    await db.update(users).set({ emailVerified: true, emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  }
  return { ok };
}

import { hashPassword } from '@/services/auth';

async function findUserByEmail(db: DB, email: string) {
  const [u] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  return u ?? null;
}

export async function requestPasswordReset(db: DB, email: string): Promise<{ code: string | null; userId: string | null }> {
  const u = await findUserByEmail(db, email);
  if (!u) return { code: null, userId: null };
  return { code: await issueCode(db, u.id, 'password_reset'), userId: u.id };
}

export async function confirmPasswordReset(db: DB, email: string, code: string, newPassword: string): Promise<{ ok: boolean }> {
  const u = await findUserByEmail(db, email);
  if (!u) return { ok: false };
  const ok = await checkCode(db, u.id, 'password_reset', code);
  if (!ok) return { ok: false };
  await db.update(users).set({ passwordHash: await hashPassword(newPassword) }).where(eq(users.id, u.id));
  return { ok: true };
}

import { requireVerified } from '@/lib/verification-gate';
import { isKycEnabled } from '@/services/platform-settings';

/**
 * Busca o usuário e lança NOT_VERIFIED se email+KYC não estiverem completos. Use nas ações de dinheiro.
 * Se o admin desligou a verificação de KYC na plataforma, o status real de documentos fica congelado
 * no banco (não é sobrescrito) — só a checagem é pulada. Assim, ao religar o KYC, quem nunca verificou
 * de fato volta a ser bloqueado até completar a verificação.
 */
export async function assertVerified(db: DB, userId: string): Promise<void> {
  const [u] = await db.select({ emailVerified: users.emailVerified, kycStatus: users.kycStatus }).from(users).where(eq(users.id, userId));
  const kycStatus = (await isKycEnabled(db)) ? (u?.kycStatus ?? 'pending') : 'approved';
  requireVerified({ emailVerified: !!u?.emailVerified, kycStatus: kycStatus as any });
}
