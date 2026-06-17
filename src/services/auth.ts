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
});

export async function signup(db: DB, input: z.infer<typeof signupSchema>): Promise<User> {
  const parsed = signupSchema.parse(input);
  if (!isValidCPF(parsed.cpf)) throw new DomainError('CPF inválido', 'INVALID_CPF');
  const cpf = normalizeCPF(parsed.cpf);
  const email = parsed.email.toLowerCase();
  const username = normalizeUsername(parsed.username);
  if (!validateUsername(username).ok) throw new DomainError('nome de usuário inválido', 'INVALID_USERNAME');

  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.email, email), eq(users.cpf, cpf), eq(users.username, username)));
  if (existing.length > 0) throw new ConflictError('email, CPF ou nome de usuário já cadastrado');

  const passwordHash = await hashPassword(parsed.password);
  try {
    return await db.transaction(async (tx) => {
      const [u] = await tx.insert(users).values({ email, cpf, passwordHash, username }).returning();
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
