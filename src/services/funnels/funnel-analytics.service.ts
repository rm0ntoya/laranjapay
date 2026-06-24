// src/services/funnels/funnel-analytics.service.ts
import { and, eq, gte, lte, inArray, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { funnelSales, funnelEvents, funnelSubscriptions, telegramContacts } from "@/db/schema";
import type { RankingConfig } from "@/domain/funnel/config-types";
import { requireFunnelOwned } from "./funnel.service";

export type RankingEntry = { contactId: string; name: string; value: number };

const PERIOD_DAYS: Record<Exclude<RankingConfig["period"], "all_time">, number> = {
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
  opts: {
    funnelId: string;
    criteria: RankingConfig["criteria"];
    period: RankingConfig["period"];
    limit: number;
  },
): Promise<RankingEntry[]> {
  const { funnelId, criteria, period, limit } = opts;

  const conds = [eq(funnelSales.funnelId, funnelId), eq(funnelSales.status, "paid")];
  if (period !== "all_time") {
    const since = new Date(Date.now() - PERIOD_DAYS[period] * 86400000);
    conds.push(gte(funnelSales.paidAt, since));
  }

  const valueExpr =
    criteria === "amount_spent"
      ? sql<number>`COALESCE(SUM(${funnelSales.totalCents}), 0)`
      : criteria === "purchase_count"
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
    name: r.firstName ?? "Cliente",
    value: Number(r.value),
  }));
}

export interface FunnelMetrics {
  leads: number;
  planClicks: number;
  pixCreated: number;
  pixPaid: number;
  conversionRate: number; // pixPaid/leads, 0 if leads=0
  revenueCents: number;
  avgTicketCents: number; // revenueCents/pixPaid, 0 if pixPaid=0
  orderBumpRevenueCents: number;
  upsellRevenueCents: number;
  downsellRevenueCents: number;
  packRevenueCents: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
}

/**
 * Métricas de conversão do funil para o dashboard de Conversões, agregadas
 * dentro da janela [from, to]. Receita por origem usa os valores exatos do
 * enum `saleSource` (`upsell`/`downsell`/`pack`).
 *
 * Limitação conhecida: `orderBumpRevenueCents` é um stub fixo em 0. Order bumps
 * não têm `source` próprio no enum — a receita do bump fica embutida no
 * `totalCents` da venda `main_plan`. Computar o valor exato exigiria quebrar o
 * `itemsJson` por item, o que está fora do escopo desta task.
 */
export async function funnelMetrics(
  db: DB,
  args: { userId: string; funnelId: string; from: Date; to: Date },
): Promise<FunnelMetrics> {
  const { userId, funnelId, from, to } = args;
  // Guard multi-tenant: lança NotFoundError se o funil não pertence ao usuário.
  await requireFunnelOwned(db, userId, funnelId);

  // leads: contatos distintos com evento telegram.start na janela (por createdAt).
  const [leadsRow] = await db
    .select({ n: sql<number>`COUNT(DISTINCT ${funnelEvents.contactId})` })
    .from(funnelEvents)
    .where(
      and(
        eq(funnelEvents.funnelId, funnelId),
        eq(funnelEvents.type, "telegram.start"),
        gte(funnelEvents.createdAt, from),
        lte(funnelEvents.createdAt, to),
      ),
    );
  const leads = Number(leadsRow?.n ?? 0);

  // planClicks: eventos plan.selected na janela (por createdAt).
  const [clicksRow] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(funnelEvents)
    .where(
      and(
        eq(funnelEvents.funnelId, funnelId),
        eq(funnelEvents.type, "plan.selected"),
        gte(funnelEvents.createdAt, from),
        lte(funnelEvents.createdAt, to),
      ),
    );
  const planClicks = Number(clicksRow?.n ?? 0);

  // pixCreated: vendas que chegaram à geração de PIX (qualquer status != 'cart'), por createdAt.
  const [createdRow] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(funnelSales)
    .where(
      and(
        eq(funnelSales.funnelId, funnelId),
        inArray(funnelSales.status, ["pix_created", "paid", "expired"]),
        gte(funnelSales.createdAt, from),
        lte(funnelSales.createdAt, to),
      ),
    );
  const pixCreated = Number(createdRow?.n ?? 0);

  // pixPaid + receita total + receita por origem: vendas pagas por paidAt.
  const [paidRow] = await db
    .select({
      paid: sql<number>`COUNT(*)`,
      revenue: sql<number>`COALESCE(SUM(${funnelSales.totalCents}), 0)`,
      upsell: sql<number>`COALESCE(SUM(${funnelSales.totalCents}) FILTER (WHERE ${funnelSales.source} = 'upsell'), 0)`,
      downsell: sql<number>`COALESCE(SUM(${funnelSales.totalCents}) FILTER (WHERE ${funnelSales.source} = 'downsell'), 0)`,
      pack: sql<number>`COALESCE(SUM(${funnelSales.totalCents}) FILTER (WHERE ${funnelSales.source} = 'pack'), 0)`,
    })
    .from(funnelSales)
    .where(
      and(
        eq(funnelSales.funnelId, funnelId),
        eq(funnelSales.status, "paid"),
        gte(funnelSales.paidAt, from),
        lte(funnelSales.paidAt, to),
      ),
    );
  const pixPaid = Number(paidRow?.paid ?? 0);
  const revenueCents = Number(paidRow?.revenue ?? 0);
  const upsellRevenueCents = Number(paidRow?.upsell ?? 0);
  const downsellRevenueCents = Number(paidRow?.downsell ?? 0);
  const packRevenueCents = Number(paidRow?.pack ?? 0);

  // Assinaturas: snapshot atual, sem filtro de período.
  const [activeRow] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(funnelSubscriptions)
    .where(
      and(eq(funnelSubscriptions.funnelId, funnelId), eq(funnelSubscriptions.status, "active")),
    );
  const [expiredRow] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(funnelSubscriptions)
    .where(
      and(eq(funnelSubscriptions.funnelId, funnelId), eq(funnelSubscriptions.status, "expired")),
    );

  return {
    leads,
    planClicks,
    pixCreated,
    pixPaid,
    conversionRate: leads === 0 ? 0 : pixPaid / leads,
    revenueCents,
    avgTicketCents: pixPaid === 0 ? 0 : Math.round(revenueCents / pixPaid),
    orderBumpRevenueCents: 0, // limitação conhecida: ver docstring
    upsellRevenueCents,
    downsellRevenueCents,
    packRevenueCents,
    activeSubscriptions: Number(activeRow?.n ?? 0),
    expiredSubscriptions: Number(expiredRow?.n ?? 0),
  };
}
