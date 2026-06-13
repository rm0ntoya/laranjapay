import { and, desc, eq, gte, lte, ilike, sql } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { transacoes, type Transacao } from '@/src/db/schema';
import { DomainError } from '@/src/lib/errors';

export interface ListarTransacoesFiltros {
  direcao?: Transacao['direcao'];
  estado?: Transacao['estado'];
  de?: string; // yyyy-mm-dd, início do dia em UTC
  ate?: string; // yyyy-mm-dd, fim do dia em UTC
  busca?: string; // busca por contraparte (ilike)
  limit?: number;
  offset?: number;
}

export interface ListarTransacoesResultado {
  items: Transacao[];
  total: number;
  hasMore: boolean;
}

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listarTransacoes(
  db: DB, userId: string, filtros: ListarTransacoesFiltros = {},
): Promise<ListarTransacoesResultado> {
  const limit = filtros.limit ?? LIMITE_PADRAO;
  const offset = filtros.offset ?? 0;
  if (!Number.isInteger(limit) || limit <= 0 || limit > LIMITE_MAXIMO || !Number.isInteger(offset) || offset < 0) {
    throw new DomainError('paginação inválida', 'INVALID_PAGINATION');
  }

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

  const condicoes = [eq(transacoes.userId, userId)];
  if (filtros.direcao) condicoes.push(eq(transacoes.direcao, filtros.direcao));
  if (filtros.estado) condicoes.push(eq(transacoes.estado, filtros.estado));
  if (de) condicoes.push(gte(transacoes.createdAt, de));
  if (ate) condicoes.push(lte(transacoes.createdAt, ate));
  if (filtros.busca) condicoes.push(ilike(transacoes.contraparte, `%${filtros.busca}%`));

  const where = and(...condicoes);

  const [items, totalResult] = await Promise.all([
    db.select().from(transacoes).where(where).orderBy(desc(transacoes.createdAt)).limit(limit).offset(offset),
    db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(transacoes).where(where),
  ]);

  const total = totalResult[0]?.total ?? 0;
  return { items, total, hasMore: offset + items.length < total };
}

export async function obterTransacao(db: DB, userId: string, id: string): Promise<Transacao | null> {
  if (!UUID_RE.test(id)) return null;
  const [tx] = await db.select().from(transacoes)
    .where(and(eq(transacoes.userId, userId), eq(transacoes.id, id)));
  return tx ?? null;
}
