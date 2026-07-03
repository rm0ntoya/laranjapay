import { SignJWT, jwtVerify } from 'jose';
import { randomBytes } from 'node:crypto';
import { eq, and, isNull, gt, gte, count } from 'drizzle-orm';
import type { DB, AnyDb } from '@/db/client';
import { users, mobileRefreshTokens, loginAttempts, type User } from '@/db/schema';
import { verifyPassword, hashPassword } from '@/services/auth';
import { assert2FAIfEnabled } from '@/services/two-factor';
import { hashToken } from '@/lib/api-signature';
import { DomainError } from '@/lib/errors';

const ACCESS_TOKEN_TTL_S = 15 * 60; // 15 min — curto de propósito: verificação stateless (JWT),
                                     // sem round-trip ao banco a cada request do app.
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function jwtSecret(): Uint8Array {
  const secret = process.env.MOBILE_JWT_SECRET;
  if (!secret) throw new DomainError('MOBILE_JWT_SECRET não configurado', 'CONFIG_ERROR');
  return new TextEncoder().encode(secret);
}

export interface MobileTokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface MobileJwtClaims {
  sub: string;
  typ: 'mobile';
}

/** Assina o access token JWT do app mobile (15min). Claims: { sub: userId, typ: 'mobile', exp }.
 *  Verificação é stateless (jose/HS256 com MOBILE_JWT_SECRET) — por isso o TTL é curto: não há
 *  como revogar um access token individualmente antes de expirar (só o refresh token é revogável). */
export async function signMobileAccessToken(userId: string): Promise<string> {
  return new SignJWT({ typ: 'mobile' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_S}s`)
    .sign(jwtSecret());
}

/** Verifica um access token JWT mobile. Retorna as claims se válido (assinatura ok, não expirado,
 *  typ === 'mobile'), senão null — nunca lança (chamado no hot path de todo request autenticado). */
export async function verifyMobileAccessToken(token: string): Promise<MobileJwtClaims | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret());
    if (payload.typ !== 'mobile' || typeof payload.sub !== 'string') return null;
    return { sub: payload.sub, typ: 'mobile' };
  } catch {
    return null;
  }
}

async function issueRefreshToken(db: DB, userId: string, deviceInfo?: string): Promise<string> {
  const raw = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  // Opaco + hash sha256 (hashToken), mesmo padrão de api_tokens — nunca guardar o token em texto puro.
  await db.insert(mobileRefreshTokens).values({
    userId,
    tokenHash: hashToken(raw),
    expiresAt,
    deviceInfo: deviceInfo ?? null,
  });
  return raw;
}

async function issueTokenPair(db: DB, userId: string, deviceInfo?: string): Promise<MobileTokenPair> {
  const accessToken = await signMobileAccessToken(userId);
  const refreshToken = await issueRefreshToken(db, userId, deviceInfo);
  return { accessToken, refreshToken };
}

/** Rate limit do /auth/login: máx RATE_LIMIT_MAX_ATTEMPTS tentativas FALHAS por
 *  RATE_LIMIT_WINDOW_MS, por email — só tentativas registradas por `recordFailedAttempt`
 *  contam (login com sucesso nunca bloqueia o próprio usuário). */
async function assertLoginRateLimit(db: DB, email: string): Promise<void> {
  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
  const [row] = await db.select({ n: count() }).from(loginAttempts)
    .where(and(eq(loginAttempts.email, email), gte(loginAttempts.createdAt, windowStart)));
  if ((row?.n ?? 0) >= RATE_LIMIT_MAX_ATTEMPTS) {
    throw new DomainError('muitas tentativas de login, tente novamente mais tarde', 'RATE_LIMITED');
  }
}

async function recordFailedAttempt(db: DB, email: string): Promise<void> {
  await db.insert(loginAttempts).values({ email });
}

export interface MobileLoginResult {
  user: Pick<User, 'id' | 'email' | 'fullName' | 'username'>;
  accessToken: string;
  refreshToken: string;
}

/** Login mobile: email+senha (+2FA se o usuário tiver ativado). Ao contrário do `login()` web
 *  (src/services/auth.ts), que conflaciona suspensão de conta com credencial inválida, aqui as
 *  duas situações são distinguidas: INVALID_CREDENTIALS vs ACCOUNT_SUSPENDED (contrato do app
 *  mobile exige o 423 separado). Mitiga user-enumeration por timing com o mesmo truque do
 *  `login()` (hash dummy quando o usuário não existe). */
export async function mobileLogin(
  db: DB,
  input: { email: string; password: string; twoFactorCode?: string; deviceInfo?: string },
): Promise<MobileLoginResult> {
  const email = input.email.toLowerCase().trim();
  await assertLoginRateLimit(db, email);

  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u) {
    await hashPassword('dummy-to-equalize-timing'); // mitiga user-enumeration por timing
    await recordFailedAttempt(db, email);
    throw new DomainError('email ou senha inválidos', 'INVALID_CREDENTIALS');
  }

  const passwordOk = await verifyPassword(u.passwordHash, input.password);
  if (!passwordOk) {
    await recordFailedAttempt(db, email);
    throw new DomainError('email ou senha inválidos', 'INVALID_CREDENTIALS');
  }

  // Suspensão é checada DEPOIS da senha (senha errada não deve revelar se a conta existe/está
  // suspensa) mas ANTES do 2FA, e não conta como tentativa falha pro rate limit: a senha estava
  // certa, quem está tentando entrar é o dono legítimo da conta, não um atacante forçando senha.
  if (u.status === 'suspended') {
    throw new DomainError('conta suspensa', 'ACCOUNT_SUSPENDED');
  }

  // 2FA — assert2FAIfEnabled lança TOTP_REQUIRED (sem code) ou TOTP_INVALID (code errado); a
  // rota /auth/login mapeia ambos pro mesmo 401 TWO_FACTOR_REQUIRED do contrato (ver login.ts).
  // Só TOTP_INVALID conta como tentativa falha pro rate limit: TOTP_REQUIRED é o primeiro passo
  // normal do fluxo de 2 etapas do app (chamada 1 sem code → 401 → chamada 2 com code), não é
  // sinal de força bruta; TOTP_INVALID (code errado) é.
  try {
    await assert2FAIfEnabled(db, u.id, input.twoFactorCode);
  } catch (err) {
    if (err instanceof DomainError && err.code === 'TOTP_INVALID') {
      await recordFailedAttempt(db, email);
    }
    throw err;
  }

  const { accessToken, refreshToken } = await issueTokenPair(db, u.id, input.deviceInfo);
  return {
    user: { id: u.id, email: u.email, fullName: u.fullName, username: u.username },
    accessToken,
    refreshToken,
  };
}

/** Refresh: rotaciona o par (token antigo é revogado ATOMICAMENTE antes de emitir o novo par —
 *  um UPDATE ... WHERE revoked_at IS NULL AND expires_at > now() que só "ganha" (retorna linha)
 *  pra uma chamada concorrente, evitando dois refreshes simultâneos com o mesmo token antigo
 *  emitirem dois pares válidos — mesmo padrão de claim atômico usado em cobranca-reminders,
 *  commit 562bea2). Token inválido/expirado/já revogado → REFRESH_INVALID. */
export async function mobileRefresh(db: DB, refreshToken: string, deviceInfo?: string): Promise<MobileTokenPair> {
  const tokenHash = hashToken(refreshToken);
  const now = new Date();

  const [claimed] = await db.update(mobileRefreshTokens)
    .set({ revokedAt: now })
    .where(and(
      eq(mobileRefreshTokens.tokenHash, tokenHash),
      isNull(mobileRefreshTokens.revokedAt),
      gt(mobileRefreshTokens.expiresAt, now),
    ))
    .returning();

  if (!claimed) throw new DomainError('refresh token inválido, expirado ou revogado', 'REFRESH_INVALID');

  return issueTokenPair(db, claimed.userId, deviceInfo);
}

/** Logout: revoga o refresh token. Idempotente — revogar de novo (ou um token já
 *  inexistente/revogado) não lança erro, só não afeta nenhuma linha. */
export async function mobileLogout(db: DB, refreshToken: string): Promise<void> {
  const tokenHash = hashToken(refreshToken);
  await db.update(mobileRefreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(mobileRefreshTokens.tokenHash, tokenHash), isNull(mobileRefreshTokens.revokedAt)));
}

/** Revoga TODOS os refresh tokens ativos de um usuário (usado após reset de senha — Plano 4,
 *  Task 0.1: trocar a senha deve derrubar qualquer sessão mobile já aberta, igual troca de
 *  senha na web já invalida a sessão do cookie). Idempotente, mesmo padrão do mobileLogout. */
export async function revokeAllRefreshTokens(db: AnyDb, userId: string): Promise<void> {
  await db.update(mobileRefreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(mobileRefreshTokens.userId, userId), isNull(mobileRefreshTokens.revokedAt)));
}
