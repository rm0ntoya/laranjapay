import { eq } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import * as OTPAuth from 'otpauth';
import type { DB } from '@/db/client';
import { twoFactor, users } from '@/db/schema';
import { encryptSigningKey, decryptSigningKey } from '@/lib/api-signature';
import { DomainError } from '@/lib/errors';

const ISSUER = 'LaranjaPay';

function encKey(): string {
  const k = process.env.APP_ENCRYPTION_KEY;
  if (!k) throw new DomainError('2FA indisponível: criptografia não configurada', 'CONFIG_ERROR');
  return k;
}

function buildTotp(secretBase32: string, label: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

/** Inicia setup: gera secret novo (não habilita ainda). Retorna otpauth URL + secret p/ o QR. */
export async function start2FA(db: DB, userId: string): Promise<{ otpauthUrl: string; secret: string }> {
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  if (!u) throw new DomainError('usuário não encontrado', 'NOT_FOUND');

  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  const totp = buildTotp(secret, u.email);
  const secretEnc = await encryptSigningKey(secret, encKey());

  await db.insert(twoFactor)
    .values({ userId, secretEnc, enabled: false, updatedAt: new Date() })
    .onConflictDoUpdate({ target: twoFactor.userId, set: { secretEnc, enabled: false, recoveryCodesEnc: null, verifiedAt: null, updatedAt: new Date() } });

  return { otpauthUrl: totp.toString(), secret };
}

/** Confirma o primeiro código → habilita 2FA. Gera e retorna códigos de recuperação (uma vez). */
export async function enable2FA(db: DB, userId: string, token: string): Promise<{ recoveryCodes: string[] }> {
  const [row] = await db.select().from(twoFactor).where(eq(twoFactor.userId, userId));
  if (!row) throw new DomainError('2FA não iniciado', 'TOTP_NOT_STARTED');
  if (row.enabled) throw new DomainError('2FA já está ativo', 'TOTP_ALREADY_ENABLED');

  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  const secret = await decryptSigningKey(row.secretEnc, encKey());
  if (!secret) throw new DomainError('falha ao ler secret 2FA', 'CONFIG_ERROR');

  const totp = buildTotp(secret, u?.email ?? 'user');
  if (totp.validate({ token: token.replace(/\s/g, ''), window: 1 }) === null) {
    throw new DomainError('código 2FA inválido', 'TOTP_INVALID');
  }

  const recoveryCodes = Array.from({ length: 8 }, () => randomBytes(5).toString('hex'));
  const recoveryCodesEnc = await encryptSigningKey(JSON.stringify(recoveryCodes.map(hashCode)), encKey());

  await db.update(twoFactor)
    .set({ enabled: true, verifiedAt: new Date(), recoveryCodesEnc, updatedAt: new Date() })
    .where(eq(twoFactor.userId, userId));

  return { recoveryCodes };
}

export async function is2FAEnabled(db: DB, userId: string): Promise<boolean> {
  const [row] = await db.select({ enabled: twoFactor.enabled }).from(twoFactor).where(eq(twoFactor.userId, userId));
  return !!row?.enabled;
}

/** Valida um token TOTP OU um código de recuperação (consome o de recuperação). */
export async function verify2FA(db: DB, userId: string, token: string): Promise<boolean> {
  const [row] = await db.select().from(twoFactor).where(eq(twoFactor.userId, userId));
  if (!row || !row.enabled) return false;
  const clean = token.replace(/\s/g, '');

  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
  const secret = await decryptSigningKey(row.secretEnc, encKey());
  if (secret) {
    const totp = buildTotp(secret, u?.email ?? 'user');
    if (totp.validate({ token: clean, window: 1 }) !== null) return true;
  }

  // fallback: código de recuperação (uso único)
  if (row.recoveryCodesEnc) {
    const raw = await decryptSigningKey(row.recoveryCodesEnc, encKey());
    if (raw) {
      const hashes = JSON.parse(raw) as string[];
      const h = hashCode(clean);
      const idx = hashes.indexOf(h);
      if (idx !== -1) {
        hashes.splice(idx, 1);
        const reEnc = await encryptSigningKey(JSON.stringify(hashes), encKey());
        await db.update(twoFactor).set({ recoveryCodesEnc: reEnc, updatedAt: new Date() }).where(eq(twoFactor.userId, userId));
        return true;
      }
    }
  }
  return false;
}

/** Exige 2FA válido SE o usuário tiver 2FA ativo. Não bloqueia quem não ativou (sem lockout). */
export async function assert2FAIfEnabled(db: DB, userId: string, token: string | undefined): Promise<void> {
  if (!(await is2FAEnabled(db, userId))) return;
  if (!token) throw new DomainError('código 2FA obrigatório', 'TOTP_REQUIRED');
  if (!(await verify2FA(db, userId, token))) throw new DomainError('código 2FA inválido', 'TOTP_INVALID');
}

/** Desativa 2FA (exige token válido). */
export async function disable2FA(db: DB, userId: string, token: string): Promise<void> {
  if (!(await verify2FA(db, userId, token))) throw new DomainError('código 2FA inválido', 'TOTP_INVALID');
  await db.delete(twoFactor).where(eq(twoFactor.userId, userId));
}
