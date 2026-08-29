import { argon2id, argon2Verify } from 'hash-wasm';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { eq, or } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, contas, type User } from '@/db/schema';
import { isValidCPF, normalizeCPF } from '@/domain/cpf';
import { normalizeUsername, validateUsername } from '@/domain/username';
import { ConflictError, DomainError } from '@/lib/errors';

// Parâmetros Argon2id recomendados (OWASP): memória 19MiB, 2 iterações, paralelismo 1.
// hash-wasm é WASM puro (sem binário nativo) — deploya em qualquer runtime serverless,
// e gera/valida o formato PHC argon2id padrão (compatível com hashes @node-rs/argon2).
const ARGON_OPTS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 } as const;

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  return argon2id({ password: plain, salt, ...ARGON_OPTS, outputType: 'encoded' });
}
export async function verifyPassword(hashStr: string, plain: string): Promise<boolean> {
  try {
    return await argon2Verify({ password: plain, hash: hashStr });
  } catch {
    return false;
  }
}

const signupSchema = z.object({
  email: z.string().email(),
  cpf: z.string(),
  password: z.string().min(8),
  username: z.string(),
  fullName: z.string().max(140).optional(),
  whatsapp: z.string().max(30).optional(),
  ramoAtuacao: z.string().max(80).optional(),
  site: z.string().max(200).optional(),
  // client_id do GA4, lido do cookie _ga no navegador. Opcional: quem recusou
  // cookies ou usa bloqueador simplesmente não manda.
  gaClientId: z.string().max(64).optional(),
});

/** Valida CNPJ (14 dígitos) pelos dígitos verificadores. */
export function isValidCNPJ(doc: string): boolean {
  const c = doc.replace(/\D/g, '');
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const calc = (len: number) => {
    let sum = 0;
    let pos = len - 7;
    for (let i = len; i >= 1; i--) {
      sum += Number(c[len - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

export async function signup(db: DB, input: z.infer<typeof signupSchema>): Promise<User> {
  const parsed = signupSchema.parse(input);
  const docDigits = parsed.cpf.replace(/\D/g, '');
  // aceita CPF (11) ou CNPJ (14). normalizeCPF cobre o CPF; CNPJ guarda os 14 dígitos.
  const isCnpj = docDigits.length === 14;
  if (isCnpj ? !isValidCNPJ(docDigits) : !isValidCPF(parsed.cpf)) {
    throw new DomainError('CPF/CNPJ inválido', 'INVALID_CPF');
  }
  const cpf = isCnpj ? docDigits : normalizeCPF(parsed.cpf);
  const email = parsed.email.toLowerCase();
  const username = normalizeUsername(parsed.username);
  if (!validateUsername(username).ok) throw new DomainError('nome de usuário inválido', 'INVALID_USERNAME');

  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.email, email), eq(users.cpf, cpf), eq(users.username, username)));
  if (existing.length > 0) throw new ConflictError('email, CPF ou nome de usuário já cadastrado');

  // Verifica se a senha já apareceu em vazamentos conhecidos (API k-anônima
  // Pwned Passwords) — bloqueia o cadastro com senhas comprometidas. Fail-open:
  // se a API externa falhar, isPasswordPwned já retorna false e não bloqueia.
  const { isPasswordPwned } = await import('@/lib/security/pwned-passwords');
  if (await isPasswordPwned(parsed.password)) {
    throw new DomainError(
      'Esta senha já apareceu em vazamentos de dados conhecidos. Escolha uma senha diferente.',
      'PASSWORD_PWNED',
    );
  }

  const passwordHash = await hashPassword(parsed.password);
  const user = await (async () => {
    try {
      return await db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({
          email, cpf, passwordHash, username,
          fullName: parsed.fullName,
          whatsapp: parsed.whatsapp,
          ramoAtuacao: parsed.ramoAtuacao,
          site: parsed.site,
          gaClientId: parsed.gaClientId,
        }).returning();
        await tx.insert(contas).values({ userId: u.id });
        return u;
      });
    } catch (err) {
      // race com outro signup concorrente: unique constraint do banco pega o que o SELECT acima perdeu
      if (err instanceof Error && 'code' in err && err.code === '23505') {
        throw new ConflictError('email ou CPF já cadastrado');
      }
      throw err;
    }
  })();

  // Welcome email best-effort, fora da transação (mesmo padrão do push notification
  // em webhook.ts): envio de email não pode segurar/derrubar o signup se o SMTP falhar.
  try {
    const { sendWelcomeEmail } = await import('@/lib/email/send');
    await sendWelcomeEmail(user.email, user.fullName ?? user.username ?? 'Usuário');
  } catch (err) {
    console.error('[signup] falha ao enviar welcome email', String(err));
  }

  // Customer Asaas do próprio usuário (Cliente Fixo) — best-effort, nunca segura o signup.
  try {
    const { provisionAsaasCustomerOnSignup } = await import('@/services/asaas-customer');
    const { getAsaasCustomers } = await import('@/lib/payments/instance');
    const asaasCustomers = await getAsaasCustomers();
    await provisionAsaasCustomerOnSignup(db, asaasCustomers, {
      id: user.id,
      fullName: user.fullName,
      cpf: user.cpf,
      email: user.email,
    });
  } catch (err) {
    console.error('[signup] provisão de customer Asaas falhou', String(err));
  }

  return user;
}

/** Retorna o usuário se as credenciais conferem; senão null. Não revela qual parte falhou. */
export async function login(db: DB, identifier: string, password: string): Promise<User | null> {
  const emailCandidate = identifier.toLowerCase();
  const usernameCandidate = normalizeUsername(identifier);

  const [u] = await db.select().from(users)
    .where(or(eq(users.email, emailCandidate), eq(users.username, usernameCandidate)));
  if (!u) {
    await hashPassword('dummy-to-equalize-timing'); // mitiga user-enumeration por timing
    return null;
  }
  const ok = await verifyPassword(u.passwordHash, password);
  if (!ok) return null;
  if (u.status === 'suspended') return null; // conta suspensa: trata como credencial inválida
  return u;
}

/** Troca a senha do usuário. Exige a senha atual correta; nova senha deve ter >= 8 caracteres e ser diferente da atual. */
export async function changePassword(db: DB, userId: string, currentPassword: string, newPassword: string): Promise<void> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) {
    await hashPassword('dummy-to-equalize-timing'); // mitiga timing side-channel (sessão de usuário inexistente)
    throw new DomainError('senha atual incorreta', 'INVALID_CURRENT_PASSWORD');
  }

  if (!(await verifyPassword(u.passwordHash, currentPassword))) {
    throw new DomainError('senha atual incorreta', 'INVALID_CURRENT_PASSWORD');
  }
  if (newPassword.length < 8) {
    throw new DomainError('a nova senha deve ter ao menos 8 caracteres', 'WEAK_PASSWORD');
  }
  if (newPassword === currentPassword) {
    throw new DomainError('a nova senha deve ser diferente da atual', 'SAME_PASSWORD');
  }

  const passwordHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}
