import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';
import { ConflictError, DomainError, NotFoundError } from '@/lib/errors';
import { normalizeUsername, validateUsername } from '@/domain/username';

export interface UsuarioPublico {
  id: string;
  username: string;
  nome: string | null;
  iniciais: string;
}

function iniciais(nome: string | null, username: string): string {
  const base = (nome && nome.trim()) || username;
  return base.split(/[\s_]+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'U';
}

/** Nome do vendedor pra exibir em cobrança (email/WhatsApp/lembrete): fullName, senão
 *  username, senão prefixo do email — email é sempre not-null, então isso praticamente
 *  nunca cai no fallback genérico "Vendedor LaranjaPay". */
export async function resolveMerchantDisplayName(db: DB, userId: string): Promise<string> {
  const [row] = await db.select({
    fullName: users.fullName, username: users.username, email: users.email,
  }).from(users).where(eq(users.id, userId));
  if (!row) return 'Vendedor LaranjaPay';
  if (row.fullName?.trim()) return row.fullName.trim();
  if (row.username?.trim()) return row.username.trim();
  if (row.email) return row.email.split('@')[0];
  return 'Vendedor LaranjaPay';
}

/** true se o username (normalizado) é válido E não está em uso. */
export async function usernameDisponivel(db: DB, raw: string): Promise<boolean> {
  const u = normalizeUsername(raw);
  if (!validateUsername(u).ok) return false;
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.username, u));
  return !exists;
}

/** Resolve um username p/ exibição pública. Só usuários approved + active. Não vaza PII. */
export async function buscarPorUsername(db: DB, raw: string): Promise<UsuarioPublico | null> {
  const u = normalizeUsername(raw);
  if (!validateUsername(u).ok) return null;
  const [row] = await db.select({
    id: users.id, username: users.username, nome: users.fullName,
    kyc: users.kycStatus, status: users.status,
  }).from(users).where(eq(users.username, u));
  if (!row || row.kyc !== 'approved' || row.status !== 'active' || !row.username) return null;
  return { id: row.id, username: row.username, nome: row.nome, iniciais: iniciais(row.nome, row.username) };
}

/** Troca o username do usuário (permitida 1x). Valida formato, reservados e unicidade. */
export async function alterarUsername(db: DB, userId: string, raw: string): Promise<string> {
  const u = normalizeUsername(raw);
  const v = validateUsername(u);
  if (!v.ok) throw new DomainError(v.error ?? 'nome de usuário inválido', 'INVALID_USERNAME');

  const [me] = await db.select({ changed: users.usernameChanged }).from(users).where(eq(users.id, userId));
  if (!me) throw new NotFoundError('usuário não encontrado');
  if (me.changed) throw new DomainError('você já alterou seu nome de usuário', 'USERNAME_ALREADY_CHANGED');

  const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.username, u)));
  if (taken && taken.id !== userId) throw new ConflictError('nome de usuário já em uso');

  try {
    await db.update(users).set({ username: u, usernameChanged: true }).where(eq(users.id, userId));
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      throw new ConflictError('nome de usuário já em uso');
    }
    throw err;
  }
  return u;
}
