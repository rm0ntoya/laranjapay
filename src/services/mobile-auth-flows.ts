import { randomBytes } from 'node:crypto';
import { ZodError } from 'zod';
import { and, eq, gte, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, verificationAttempts } from '@/db/schema';
import { signup } from '@/services/auth';
import { normalizeCPF } from '@/domain/cpf';
import { normalizeUsername, validateUsername } from '@/domain/username';
import {
  requestEmailCode, confirmEmailCode,
  requestPasswordReset, confirmPasswordReset,
} from '@/services/verification';
import { revokeAllRefreshTokens } from '@/services/mobile-auth';
import { sendVerificationEmail, sendPasswordResetEmail } from '@/lib/email/send';
import { DomainError } from '@/lib/errors';

/**
 * Orquestração dos 5 fluxos de auth do app mobile pré-sessão (registro, verificação de email,
 * reenvio de código, esqueci-senha, reset de senha) — Plano 4, Task 0.1. Casca fina: TODA a
 * lógica de negócio (hash de senha, validação de CPF/CNPJ, geração/checagem de código, troca de
 * senha) já existe em src/services/auth.ts e src/services/verification.ts e é reaproveitada
 * aqui sem reimplementação — este arquivo só adapta pro contrato HTTP do app mobile (que não tem
 * sessão de cookie como o web) e resolve duas lacunas que o web não tinha:
 *
 * 1) `signup()` exige `username` (obrigatório no schema Zod dele), mas o contrato mobile não
 *    coleta username (só email/senha/nome/CPF) — ver `generateUsername` abaixo.
 * 2) `signup()` faz UMA busca (email OR cpf OR username) e lança um `ConflictError` genérico
 *    (código 'CONFLICT') que não diz qual campo colidiu. O contrato mobile exige códigos
 *    distintos (EMAIL_IN_USE / CPF_IN_USE) — por isso fazemos uma pré-checagem aqui ANTES de
 *    chamar `signup()`, só para decidir qual código retornar; `signup()` continua sendo quem
 *    de fato cria o usuário e faz a checagem definitiva (protege contra corrida entre a
 *    pré-checagem e o insert).
 */

const VERIFICATION_RATE_LIMIT_MAX = 5;
const VERIFICATION_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

/** Rate limit dos endpoints de código (verify-email, resend-code, forgot-password,
 *  reset-password): 5 chamadas/15min por email, tabela `verification_attempts` (ver
 *  migrations/0056). Retorna `false` (e NÃO registra mais uma linha) se já estourou o limite;
 *  senão registra esta chamada como uma tentativa e retorna `true`. */
async function checkVerificationRateLimit(db: DB, email: string): Promise<boolean> {
  const windowStart = new Date(Date.now() - VERIFICATION_RATE_LIMIT_WINDOW_MS);
  const [row] = await db.select({ n: count() }).from(verificationAttempts)
    .where(and(eq(verificationAttempts.email, email), gte(verificationAttempts.createdAt, windowStart)));
  if ((row?.n ?? 0) >= VERIFICATION_RATE_LIMIT_MAX) return false;
  await db.insert(verificationAttempts).values({ email });
  return true;
}

function randomSuffix(): string {
  return randomBytes(3).toString('hex'); // 6 chars hex — só [a-f0-9], nunca quebra a regex de username
}

/** Gera um username válido e único a partir do email, já que o contrato de registro mobile não
 *  coleta um username (diferente do signup web). Tenta o local-part do email normalizado
 *  primeiro; se inválido/reservado/colidir, cai pra sufixos aleatórios até achar um livre. */
async function generateUsername(db: DB, email: string): Promise<string> {
  const local = email.split('@')[0] ?? 'user';
  let base = normalizeUsername(local).replace(/[^a-z0-9_]/g, '').replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '');
  if (base.length > 16) base = base.slice(0, 16).replace(/_+$/g, '');
  if (base.length < 3 || !validateUsername(base).ok) base = `user${randomSuffix()}`;

  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = attempt === 0 ? base : `${base}${randomSuffix()}`.slice(0, 20);
    if (!validateUsername(candidate).ok) continue;
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate));
    if (!existing) return candidate;
  }
  // fallback final, praticamente impossível de colidir
  return `user${randomBytes(8).toString('hex')}`;
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName?: string;
  cpf: string;
}

export interface RegisterResult {
  userId: string;
}

/** POST /v2/auth/register — cria a conta (mesma lógica de `signup()` do web: hash argon2id,
 *  cria `users` + `contas`) e dispara o código de verificação de email (best-effort, igual o
 *  fluxo web faz em `signupFn`). `kycStatus` nasce `pending` por default de schema — o toggle
 *  `platform_settings.kyc_enabled` não precisa de tratamento especial aqui: quem já respeita o
 *  toggle é o GATING (assertVerified/getVerificationStatusFn), não o registro em si. */
export async function registerMobile(db: DB, input: RegisterInput): Promise<RegisterResult> {
  const email = input.email.trim().toLowerCase();
  const cpfDigits = input.cpf.replace(/\D/g, '');
  const cpfKey = cpfDigits.length === 14 ? cpfDigits : normalizeCPF(input.cpf);

  const [existingEmail] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existingEmail) throw new DomainError('e-mail já cadastrado', 'EMAIL_IN_USE');
  const [existingCpf] = await db.select({ id: users.id }).from(users).where(eq(users.cpf, cpfKey));
  if (existingCpf) throw new DomainError('CPF/CNPJ já cadastrado', 'CPF_IN_USE');

  const username = await generateUsername(db, email);

  let user;
  try {
    user = await signup(db, { email, cpf: input.cpf, password: input.password, username, fullName: input.fullName });
  } catch (err) {
    if (err instanceof ZodError) {
      const isWeakPassword = err.issues.some((i) => i.path[0] === 'password');
      if (isWeakPassword) throw new DomainError('senha fraca — use ao menos 8 caracteres', 'WEAK_PASSWORD');
      throw new DomainError('dados de cadastro inválidos', 'INVALID_INPUT');
    }
    // ConflictError de corrida (email/cpf/username colidiu entre a pré-checagem e o insert) ou
    // DomainError de CPF/CNPJ inválido (INVALID_CPF) — repassa o código real do signup().
    throw err;
  }

  try {
    const { code } = await requestEmailCode(db, user.id);
    await sendVerificationEmail(user.email, code);
  } catch (err) {
    console.error('[mobile-auth-flows] falha ao enviar email de verificação', String(err));
  }

  return { userId: user.id };
}

/** POST /v2/auth/verify-email */
export async function verifyEmailMobile(db: DB, input: { email: string; code: string }): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (!(await checkVerificationRateLimit(db, email))) {
    throw new DomainError('muitas tentativas, tente novamente mais tarde', 'RATE_LIMITED');
  }
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  // conta inexistente é tratada igual código errado — não revela existência da conta.
  const ok = u ? (await confirmEmailCode(db, u.id, input.code)).ok : false;
  if (!ok) throw new DomainError('código inválido', 'INVALID_CODE');
}

/** POST /v2/auth/resend-code — sempre resolve (nunca lança), mesmo padrão anti-enumeração do
 *  `requestEmailCodeFn` web: se a conta não existe, ou o rate limit estourou, simplesmente não
 *  emite/envia nada, mas a resposta HTTP é idêntica em todos os casos. */
export async function resendCodeMobile(db: DB, input: { email: string }): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (!(await checkVerificationRateLimit(db, email))) return;
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u) return;
  try {
    const { code } = await requestEmailCode(db, u.id);
    await sendVerificationEmail(u.email, code);
  } catch (err) {
    console.error('[mobile-auth-flows] falha ao reenviar código de verificação', String(err));
  }
}

/** POST /v2/auth/forgot-password — sempre resolve; espelha `requestPasswordResetFn` web
 *  (que já não vaza existência de conta: `requestPasswordReset` retorna code:null se o email
 *  não existe, e aqui simplesmente não enviamos email nesse caso). */
export async function forgotPasswordMobile(db: DB, input: { email: string }): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (!(await checkVerificationRateLimit(db, email))) return;
  const { code } = await requestPasswordReset(db, email);
  if (!code) return;
  try {
    await sendPasswordResetEmail(email, code);
  } catch (err) {
    console.error('[mobile-auth-flows] falha ao enviar email de reset de senha', String(err));
  }
}

/** POST /v2/auth/reset-password — troca a senha (reaproveita `confirmPasswordReset`, que já
 *  cuida do hash) e revoga todos os refresh tokens mobile ativos do usuário: trocar a senha deve
 *  derrubar qualquer sessão já aberta no app, igual a troca de senha na web já invalida a sessão
 *  do cookie (ver changePasswordFn não fazer isso hoje — é uma lacuna pré-existente do web, fora
 *  de escopo desta task; aqui tratamos porque o brief pede explicitamente). */
export async function resetPasswordMobile(
  db: DB,
  input: { email: string; code: string; newPassword: string },
): Promise<void> {
  const email = input.email.trim().toLowerCase();
  if (!(await checkVerificationRateLimit(db, email))) {
    throw new DomainError('muitas tentativas, tente novamente mais tarde', 'RATE_LIMITED');
  }
  const { ok } = await confirmPasswordReset(db, email, input.code, input.newPassword);
  if (!ok) throw new DomainError('código inválido', 'INVALID_CODE');

  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (u) await revokeAllRefreshTokens(db, u.id);
}
