import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, contas, kycSessions } from '@/db/schema';
import { DomainError } from '@/lib/errors';
import type { WalletId } from '@/lib/payments/types';
import { listarDispositivos, listarLogins } from './login-events';
import { listarTransacoes } from '@/services/extrato';
import { movimentadoPorCarteira } from './transacoes';

export interface ListarUsuariosArgs {
  q?: string; status?: 'active' | 'suspended'; kyc?: 'pending' | 'in_review' | 'approved' | 'rejected';
  limit?: number; offset?: number;
}
export interface UsuarioListItem {
  id: string; fullName: string | null; email: string; username: string | null; cpf: string;
  status: string; kycStatus: string; saldoDisponivelCents: number; createdAt: Date;
}

export async function listarUsuarios(db: DB, args: ListarUsuariosArgs): Promise<{ items: UsuarioListItem[]; total: number }> {
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
  const offset = Math.max(args.offset ?? 0, 0);
  const conds = [];
  if (args.q) {
    const like = `%${args.q}%`;
    conds.push(or(ilike(users.email, like), ilike(users.username, like), ilike(users.fullName, like), eq(users.cpf, args.q.replace(/\D/g, ''))));
  }
  if (args.status) conds.push(eq(users.status, args.status));
  if (args.kyc) conds.push(eq(users.kycStatus, args.kyc));
  const where = conds.length ? and(...conds) : undefined;

  const items = await db.select({
    id: users.id, fullName: users.fullName, email: users.email, username: users.username, cpf: users.cpf,
    status: users.status, kycStatus: users.kycStatus, saldoDisponivelCents: contas.saldoDisponivelCents, createdAt: users.createdAt,
  }).from(users).leftJoin(contas, eq(contas.userId, users.id)).where(where)
    .orderBy(desc(users.createdAt)).limit(limit).offset(offset);

  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(users).where(where);
  return { items: items.map((i) => ({ ...i, saldoDisponivelCents: Number(i.saldoDisponivelCents ?? 0) })), total: Number(total) };
}

export interface UsuarioDetalhe extends UsuarioListItem {
  saldoALiberarCents: number; dailyLimitCents: number;
  kyc: { status: string; updatedAt: Date | null } | null;
  contato: { whatsapp: string | null; ramoAtuacao: string | null; site: string | null };
  endereco: {
    cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null;
    bairro: string | null; cidade: string | null; uf: string | null;
  };
  saldoTotalCents: number;
  movimentadoPorCarteira: Record<string, number>;
  partnerEnabled: boolean;
  /** Usado pela tela de admin para esconder "Acessar conta" quando o alvo é outro admin
   *  (impersonar admin é bloqueado no servidor — aqui é só não oferecer o botão). */
  role: 'user' | 'admin';
}

export async function detalheUsuario(db: DB, userId: string): Promise<UsuarioDetalhe | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return null;
  const [c] = await db.select().from(contas).where(eq(contas.userId, userId));
  const [k] = await db.select().from(kycSessions).where(eq(kycSessions.userId, userId));
  const carteiras = await movimentadoPorCarteira(db, userId);
  const saldoDisponivelCents = Number(c?.saldoDisponivelCents ?? 0);
  const { getSaldoPendenteCartao } = await import('@/services/card-balance-release');
  const saldoALiberarCents = await getSaldoPendenteCartao(db, userId);
  return {
    id: u.id, fullName: u.fullName, email: u.email, username: u.username, cpf: u.cpf,
    status: u.status, kycStatus: u.kycStatus, createdAt: u.createdAt, role: u.role,
    saldoDisponivelCents, saldoALiberarCents,
    saldoTotalCents: saldoDisponivelCents + saldoALiberarCents,
    dailyLimitCents: Number(c?.dailyLimitCents ?? 0),
    kyc: k ? { status: k.diditStatus, updatedAt: k.updatedAt } : null,
    contato: { whatsapp: u.whatsapp, ramoAtuacao: u.ramoAtuacao, site: u.site },
    endereco: {
      cep: u.cep, logradouro: u.logradouro, numero: u.numero, complemento: u.complemento,
      bairro: u.bairro, cidade: u.cidade, uf: u.uf,
    },
    movimentadoPorCarteira: carteiras,
    partnerEnabled: u.partnerEnabled,
  };
}

export async function suspenderUsuario(db: DB, userId: string): Promise<void> {
  await db.update(users).set({ status: 'suspended' }).where(eq(users.id, userId));

  try {
    const [u] = await db.select({ email: users.email, fullName: users.fullName, username: users.username })
      .from(users).where(eq(users.id, userId));
    if (u?.email) {
      const { sendAccountDeactivatedEmail } = await import('@/lib/email/send');
      await sendAccountDeactivatedEmail(u.email, u.fullName ?? u.username ?? 'Usuário');
    }
  } catch (err) {
    console.error('[suspenderUsuario] falha ao enviar email de conta desativada', String(err));
  }
}

export async function reativarUsuario(db: DB, userId: string): Promise<void> {
  await db.update(users).set({ status: 'active' }).where(eq(users.id, userId));
}

export async function ajustarLimiteDiario(db: DB, userId: string, cents: number): Promise<void> {
  if (!Number.isInteger(cents) || cents < 0) throw new DomainError('limite inválido', 'INVALID_LIMIT');
  await db.update(contas).set({ dailyLimitCents: cents, updatedAt: new Date() }).where(eq(contas.userId, userId));
}

/** Crédito manual de saldo por suporte/admin (ex.: ajuste, teste, cortesia). Passa pelo
 *  mesmo caminho de um cash-in real (transacoes + ledger_entries + saldo por carteira),
 *  só que sem provedor de pagamento por trás — fica registrado como tal no motivo. */
export async function creditarSaldoManual(
  db: DB, userId: string, wallet: WalletId, cents: number, motivo: string,
): Promise<void> {
  if (!Number.isInteger(cents) || cents <= 0) throw new DomainError('valor inválido', 'INVALID_AMOUNT');
  if (!motivo.trim()) throw new DomainError('motivo é obrigatório', 'MISSING_REQUIRED_FIELD');
  const { creditCashIn } = await import('@/services/ledger');
  await creditCashIn(db, {
    userId,
    idempotencyKey: `admin-credit:${userId}:${Date.now()}`,
    valorBaseCents: cents,
    taxaCents: 0,
    custoGatewayCents: 0,
    provider: wallet,
    contraparte: `Crédito manual (admin): ${motivo.trim()}`,
  });
}

/** Débito manual de saldo por suporte/admin (ex.: correção de crédito indevido). Nunca
 *  deixa a carteira negativa — ver debitManual em services/ledger.ts. */
export async function debitarSaldoManual(
  db: DB, userId: string, wallet: WalletId, cents: number, motivo: string,
): Promise<void> {
  const { debitManual } = await import('@/services/ledger');
  await debitManual(db, { userId, wallet, cents, motivo });
}

/** Saldo de cada carteira do usuário — pro painel admin decidir de onde creditar/debitar. */
export async function saldoPorCarteira(db: DB, userId: string): Promise<Record<WalletId, number>> {
  const { getSaldoPorCarteira } = await import('@/services/ledger');
  return getSaldoPorCarteira(db, userId);
}

export async function revisarKyc(db: DB, userId: string, decisao: 'approved' | 'rejected'): Promise<void> {
  await db.update(users).set({ kycStatus: decisao }).where(eq(users.id, userId));
}

export interface Dossie {
  cadastro: UsuarioDetalhe;
  dispositivos: Awaited<ReturnType<typeof listarDispositivos>>;
  logins: Awaited<ReturnType<typeof listarLogins>>;
  transacoes: Awaited<ReturnType<typeof listarTransacoes>>['items'];
  geradoEm: string;
}

export async function montarDossie(db: DB, userId: string): Promise<Dossie | null> {
  const cadastro = await detalheUsuario(db, userId);
  if (!cadastro) return null;
  const [dispositivos, logins, tx] = await Promise.all([
    listarDispositivos(db, userId),
    listarLogins(db, userId, 100),
    listarTransacoes(db, userId, { limit: 100, offset: 0 }),
  ]);
  return { cadastro, dispositivos, logins, transacoes: tx.items, geradoEm: new Date().toISOString() };
}

export interface CriarUsuarioAprovadoInput {
  email: string; cpf: string; password: string; username: string; fullName?: string;
}

/**
 * Cria conta já com KYC aprovado e email verificado, pulando os fluxos normais
 * de verificação (documento/email/telefone) — uso admin only, para onboarding
 * manual (ex: cliente atendido offline). Mesma validação de CPF/username/
 * duplicidade do signup público; senha definida diretamente pelo admin.
 */
export async function criarUsuarioAprovado(db: DB, input: CriarUsuarioAprovadoInput): Promise<{ id: string; email: string; username: string }> {
  const { hashPassword } = await import('@/services/auth');
  const { isValidCPF, normalizeCPF } = await import('@/domain/cpf');
  const { normalizeUsername, validateUsername } = await import('@/domain/username');
  const { ConflictError } = await import('@/lib/errors');

  const docDigits = input.cpf.replace(/\D/g, '');
  const isCnpj = docDigits.length === 14;
  if (!isCnpj && !isValidCPF(input.cpf)) throw new DomainError('CPF inválido', 'INVALID_CPF');
  const cpf = isCnpj ? docDigits : normalizeCPF(input.cpf);
  const email = input.email.toLowerCase();
  const username = normalizeUsername(input.username);
  if (!validateUsername(username).ok) throw new DomainError('nome de usuário inválido', 'INVALID_USERNAME');
  if (input.password.length < 8) throw new DomainError('senha deve ter ao menos 8 caracteres', 'INVALID_PASSWORD');

  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.email, email), eq(users.cpf, cpf), eq(users.username, username)));
  if (existing.length > 0) throw new ConflictError('email, CPF ou nome de usuário já cadastrado');

  const passwordHash = await hashPassword(input.password);
  const user = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({
      email, cpf, passwordHash, username,
      fullName: input.fullName,
      kycStatus: 'approved',
      emailVerified: true,
      emailVerifiedAt: new Date(),
    }).returning();
    await tx.insert(contas).values({ userId: u.id });
    return u;
  });
  return { id: user.id, email: user.email, username: user.username! };
}
