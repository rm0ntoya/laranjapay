// src/services/funnels/funnel-analytics.service.ts
import { and, eq, gte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { funnelSales, telegramContacts } from '@/db/schema';
import type { RankingConfig } from '@/domain/funnel/config-types';

export type RankingEntry = { contactId: string; name: string; value: number };

const PERIOD_DAYS: Record<Exclude<RankingConfig['period'], 'all_time'>, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

/**
 * Top assinantes de um funil sobre vendas pagas (`status='paid'`).
 * Agrupa por contato e ordena DESC pelo `value` do critério escolhido.
 *
 * Critérios:
 *  - amount_spent:      value = SUM(totalCents)  por contato
 *  - purchase_count:    value = COUNT(*)         por contato
 *  - subscription_time: value = dias desde MIN(paidAt) do contato neste funil.
 *      Proxy simples: não há rastreio dedicado de "início de assinatura"
 *      além de funnel_subscriptions.startedAt; usamos a 1a venda paga como
 *      aproximação para evitar acoplamento à tabela de assinaturas.
 *
 * Período filtra sobre `paidAt` (daily=24h, weekly=7d, monthly=30d, all_time=sem filtro).
 */
export async function topAssinantes(
  db: DB,
  opts: { funnelId: string; criteria: RankingConfig['criteria']; period: RankingConfig['period']; limit: number },
): Promise<RankingEntry[]> {
  const { funnelId, criteria, period, limit } = opts;

  const conds = [eq(funnelSales.funnelId, funnelId), eq(funnelSales.status, 'paid')];
  if (period !== 'all_time') {
    const since = new Date(Date.now() - PERIOD_DAYS[period] * 86400000);
    conds.push(gte(funnelSales.paidAt, since));
  }

  const valueExpr =
    criteria === 'amount_spent'
      ? sql<number>`COALESCE(SUM(${funnelSales.totalCents}), 0)`
      : criteria === 'purchase_count'
        ? sql<number>`COUNT(*)`
        : // subscription_time → dias desde a 1a venda paga
          sql<number>`FLOOR(EXTRACT(EPOCH FROM (NOW() - MIN(${funnelSales.paidAt}))) / 86400)`;

  const rows = await db
    .select({
      contactId: funnelSales.contactId,
      firstName: telegramContacts.firstName,
      value: valueExpr,
    })
    .from(funnelSales)
    .innerJoin(telegramContacts, eq(telegramContacts.id, funnelSales.contactId))
    .where(and(...conds))
    .groupBy(funnelSales.contactId, telegramContacts.firstName)
    .orderBy(sql`${valueExpr} DESC`)
    .limit(limit);

  return rows.map((r) => ({
    contactId: r.contactId,
    name: r.firstName ?? 'Cliente',
    value: Number(r.value),
  }));
}
