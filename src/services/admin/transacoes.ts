import { and, desc, eq, gte, lte, ilike, or, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, users, type Transacao } from '@/db/schema';
import { DomainError } from '@/lib/errors';

export interface ListarTransacoesAdminFiltros {
  userId?: string;
  direcao?: Transacao['direcao'];
  estado?: Transacao['estado'];
  provider?: string;
  de?: string; // yyyy-mm-dd
  ate?: string; // yyyy-mm-dd
  busca?: string; // contraparte, email ou nome do usuário
  limit?: number;
  offset?: number;
}

export interface TransacaoComUsuario extends Transacao {
  usuarioEmail: string;
  usuarioNome: string | null;
}

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listarTransacoesAdmin(
  db: DB, filtros: ListarTransacoesAdminFiltros = {},
): Promise<{ items: TransacaoComUsuario[]; total: number; hasMore: boolean }> {
  const limit = Math.min(Math.max(filtros.limit ?? LIMITE_PADRAO, 1), LIMITE_MAXIMO);
  const offset = Math.max(filtros.offset ?? 0, 0);

  let de: Date | undefined;
  let ate: Date | undefined;
  if (filtros.de !== undefined) {
    de = new Date(`${filtros.de}T00:00:00.000Z`);
    if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');
  }
  if (filtros.ate !== undefined) {
    ate = new Date(`${filtros.ate}T23:59:59.999Z`);
    if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');
  }
  if (de && ate && de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  const condicoes = [];
  if (filtros.userId) condicoes.push(eq(transacoes.userId, filtros.userId));
  if (filtros.direcao) condicoes.push(eq(transacoes.direcao, filtros.direcao));
  if (filtros.estado) condicoes.push(eq(transacoes.estado, filtros.estado));
  if (filtros.provider) condicoes.push(eq(transacoes.provider, filtros.provider));
  if (de) condicoes.push(gte(transacoes.createdAt, de));
  if (ate) condicoes.push(lte(transacoes.createdAt, ate));
  if (filtros.busca) {
    const like = `%${filtros.busca}%`;
    condicoes.push(or(ilike(transacoes.contraparte, like), ilike(users.email, like), ilike(users.fullName, like)));
  }
  const where = condicoes.length ? and(...condicoes) : undefined;

  const [items, totalResult] = await Promise.all([
    db.select({
      id: transacoes.id, userId: transacoes.userId, direcao: transacoes.direcao, estado: transacoes.estado,
      valorBaseCents: transacoes.valorBaseCents, taxaCents: transacoes.taxaCents, custoGatewayCents: transacoes.custoGatewayCents,
      liquidoCents: transacoes.liquidoCents, contraparte: transacoes.contraparte, providerRef: transacoes.providerRef,
      provider: transacoes.provider, idempotencyKey: transacoes.idempotencyKey, externalId: transacoes.externalId,
      apiAppId: transacoes.apiAppId, createdAt: transacoes.createdAt, estornada: transacoes.estornada, estornadaEm: transacoes.estornadaEm,
    pixKey: transacoes.pixKey, pixKeyType: transacoes.pixKeyType, recipientDocument: transacoes.recipientDocument, retryOf: transacoes.retryOf,
      usuarioEmail: users.email, usuarioNome: users.fullName,
    }).from(transacoes).innerJoin(users, eq(users.id, transacoes.userId)).where(where)
      .orderBy(desc(transacoes.createdAt)).limit(limit).offset(offset),
    db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(transacoes).innerJoin(users, eq(users.id, transacoes.userId)).where(where),
  ]);

  const total = totalResult[0]?.total ?? 0;
  return { items, total, hasMore: offset + items.length < total };
}

export async function obterTransacaoAdmin(db: DB, id: string): Promise<TransacaoComUsuario | null> {
  if (!UUID_RE.test(id)) return null;
  const [tx] = await db.select({
    id: transacoes.id, userId: transacoes.userId, direcao: transacoes.direcao, estado: transacoes.estado,
    valorBaseCents: transacoes.valorBaseCents, taxaCents: transacoes.taxaCents, custoGatewayCents: transacoes.custoGatewayCents,
    liquidoCents: transacoes.liquidoCents, contraparte: transacoes.contraparte, providerRef: transacoes.providerRef,
    provider: transacoes.provider, idempotencyKey: transacoes.idempotencyKey, externalId: transacoes.externalId,
    apiAppId: transacoes.apiAppId, createdAt: transacoes.createdAt, estornada: transacoes.estornada, estornadaEm: transacoes.estornadaEm,
    pixKey: transacoes.pixKey, pixKeyType: transacoes.pixKeyType, recipientDocument: transacoes.recipientDocument, retryOf: transacoes.retryOf,
    usuarioEmail: users.email, usuarioNome: users.fullName,
  }).from(transacoes).innerJoin(users, eq(users.id, transacoes.userId)).where(eq(transacoes.id, id));
  return tx ?? null;
}

/**
 * Soma o líquido de transações concluídas por provider — histórico de "quanto passou por cada
 * carteira". liquidoCents já vem com o sinal certo (positivo no cash_in, negativo no cash_out —
 * ver debitCashOut/creditCashIn em services/ledger.ts), então soma direta já dá o líquido; um
 * CASE invertendo o sinal do cash_out (versão antiga) contava saque como crédito por engano.
 */
export async function movimentadoPorCarteira(db: DB, userId: string): Promise<Record<string, number>> {
  const rows = await db.select({
    provider: transacoes.provider,
    total: sql<number>`sum(${transacoes.liquidoCents})`.mapWith(Number),
  }).from(transacoes)
    .where(and(eq(transacoes.userId, userId), or(eq(transacoes.estado, 'confirmed'), eq(transacoes.estado, 'completed'))))
    .groupBy(transacoes.provider);
  return Object.fromEntries(rows.map((r) => [r.provider, r.total ?? 0]));
}
