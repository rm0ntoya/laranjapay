import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cardCobrancas, linkPayments, paymentLinks, transacoes, users } from '@/db/schema';
import { DomainError } from '@/lib/errors';

/** Listagem das vendas no CARTÃO. Existe porque `card_cobrancas` não tinha nenhuma tela:
 *  cartão não vira linha em `transacoes` no momento do pagamento (só na liberação do saldo,
 *  feita pelo cron card-balance-release), então uma venda aprovada era invisível no extrato,
 *  no dashboard e no admin — o vendedor não tinha como sequer saber que vendeu. */

export type CardVendaStatus = 'pending' | 'confirmed' | 'received' | 'refused' | 'refunded' | 'chargeback';

export interface CardVenda {
  id: string;
  status: CardVendaStatus;
  valorCents: number;
  taxaCents: number;
  liquidoCents: number;
  installmentCount: number;
  cardBrand: string | null;
  cardLast4: string | null;
  asaasPaymentId: string | null;
  descricao: string | null;
  refusedReason: string | null;
  payerName: string;
  payerEmail: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
  receivedAt: Date | null;
  availableAt: Date | null;
  releasedAt: Date | null;
  linkSlug: string | null;
  linkTitle: string | null;
  /** id da transação de crédito no extrato, quando o saldo já foi liberado. */
  transacaoId: string | null;
  /** Só no admin. */
  vendedorEmail?: string | null;
  vendedorId?: string;
}

export interface ListarCardVendasFiltros {
  status?: CardVendaStatus;
  limit?: number;
  offset?: number;
}

export interface ListarCardVendasResultado {
  items: CardVenda[];
  total: number;
  hasMore: boolean;
  /** Líquido já aprovado que ainda não caiu no saldo disponível. */
  pendenteCents: number;
}

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

const COLUNAS = {
  id: cardCobrancas.id,
  status: cardCobrancas.status,
  valorCents: cardCobrancas.valorCents,
  taxaCents: cardCobrancas.taxaCents,
  liquidoCents: cardCobrancas.liquidoCents,
  installmentCount: cardCobrancas.installmentCount,
  cardBrand: cardCobrancas.cardBrand,
  cardLast4: cardCobrancas.cardLast4,
  asaasPaymentId: cardCobrancas.asaasPaymentId,
  descricao: cardCobrancas.descricao,
  refusedReason: cardCobrancas.refusedReason,
  payerName: cardCobrancas.payerName,
  payerEmail: cardCobrancas.payerEmail,
  createdAt: cardCobrancas.createdAt,
  confirmedAt: cardCobrancas.confirmedAt,
  receivedAt: cardCobrancas.receivedAt,
  availableAt: cardCobrancas.availableAt,
  releasedAt: cardCobrancas.releasedAt,
  linkSlug: paymentLinks.slug,
  linkTitle: paymentLinks.title,
  transacaoId: transacoes.id,
} as const;

/** `link_payments` some quando a cobrança é recusada (rollback compensatório em
 *  card-checkout.ts), por isso os joins de link são LEFT. O join em `transacoes` casa pela
 *  idempotencyKey determinística `cardcob:<id>` usada por creditCashIn na liberação. */
function baseQuery(db: DB) {
  return db
    .select(COLUNAS)
    .from(cardCobrancas)
    .leftJoin(linkPayments, eq(linkPayments.cardCobrancaId, cardCobrancas.id))
    .leftJoin(paymentLinks, eq(paymentLinks.id, linkPayments.paymentLinkId))
    .leftJoin(
      transacoes,
      eq(transacoes.idempotencyKey, sql`'cardcob:' || ${cardCobrancas.id}::text`),
    );
}

function validarPaginacao(limit: number, offset: number): void {
  if (
    !Number.isInteger(limit) || limit <= 0 || limit > LIMITE_MAXIMO ||
    !Number.isInteger(offset) || offset < 0
  ) {
    throw new DomainError('paginação inválida', 'INVALID_PAGINATION');
  }
}

export async function listarCardVendas(
  db: DB, userId: string, filtros: ListarCardVendasFiltros = {},
): Promise<ListarCardVendasResultado> {
  const limit = filtros.limit ?? LIMITE_PADRAO;
  const offset = filtros.offset ?? 0;
  validarPaginacao(limit, offset);

  const condicoes = [eq(cardCobrancas.userId, userId)];
  if (filtros.status) condicoes.push(eq(cardCobrancas.status, filtros.status));
  const where = and(...condicoes);

  const [items, totalResult, pendente] = await Promise.all([
    baseQuery(db).where(where).orderBy(desc(cardCobrancas.createdAt)).limit(limit).offset(offset),
    db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(cardCobrancas).where(where),
    (await import('@/services/card-balance-release')).getSaldoPendenteCartao(db, userId),
  ]);

  const total = totalResult[0]?.total ?? 0;
  return { items: items as CardVenda[], total, hasMore: offset + items.length < total, pendenteCents: pendente };
}

/** Versão admin: sem filtro por usuário, com o e-mail do vendedor junto. */
export async function listarCardVendasAdmin(
  db: DB, filtros: ListarCardVendasFiltros = {},
): Promise<ListarCardVendasResultado> {
  const limit = filtros.limit ?? LIMITE_PADRAO;
  const offset = filtros.offset ?? 0;
  validarPaginacao(limit, offset);

  const where = filtros.status ? eq(cardCobrancas.status, filtros.status) : undefined;

  const [items, totalResult, pendenteResult] = await Promise.all([
    db
      .select({ ...COLUNAS, vendedorEmail: users.email, vendedorId: users.id })
      .from(cardCobrancas)
      .leftJoin(linkPayments, eq(linkPayments.cardCobrancaId, cardCobrancas.id))
      .leftJoin(paymentLinks, eq(paymentLinks.id, linkPayments.paymentLinkId))
      .leftJoin(users, eq(users.id, cardCobrancas.userId))
      .leftJoin(
        transacoes,
        eq(transacoes.idempotencyKey, sql`'cardcob:' || ${cardCobrancas.id}::text`),
      )
      .where(where)
      .orderBy(desc(cardCobrancas.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(cardCobrancas).where(where),
    db
      .select({ s: sql<number>`coalesce(sum(${cardCobrancas.liquidoCents}), 0)`.mapWith(Number) })
      .from(cardCobrancas)
      .where(and(
        inArray(cardCobrancas.status, ['confirmed', 'received']),
        sql`${cardCobrancas.releasedAt} is null`,
      )),
  ]);

  const total = totalResult[0]?.total ?? 0;
  return {
    items: items as CardVenda[],
    total,
    hasMore: offset + items.length < total,
    pendenteCents: pendenteResult[0]?.s ?? 0,
  };
}
