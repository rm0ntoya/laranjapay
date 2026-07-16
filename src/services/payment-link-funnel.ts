import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, paymentLinkClicks, linkPayments, linkPlans } from '@/db/schema';

export interface FunilLinkView {
  cliques: number;
  checkoutsIniciados: number;
  pagos: number;
  receitaPorPlano: { planId: string; planoNome: string | null; receitaCents: number; pagamentos: number }[];
}

/** Funil de conversão do link (cliques → checkouts iniciados → pagos) + receita por
 *  plano. Escopado ao dono do link (retorna zeros se o link não existir ou pertencer a
 *  outro usuário — mesmo padrão de isolamento de `resumoCliquesLink`).
 *
 *  `receitaPorPlano` lista TODOS os planos do link (LEFT JOIN), inclusive os que nunca
 *  tiveram pagamento — aparecem com receitaCents:0/pagamentos:0. Isso deixa visível pro
 *  vendedor que aquele plano ainda não vendeu, em vez de sumir da lista silenciosamente. */
export async function funilLink(db: DB, userId: string, linkId: string): Promise<FunilLinkView> {
  const [owned] = await db.select({ id: paymentLinks.id }).from(paymentLinks)
    .where(and(eq(paymentLinks.id, linkId), eq(paymentLinks.userId, userId)));
  if (!owned) return { cliques: 0, checkoutsIniciados: 0, pagos: 0, receitaPorPlano: [] };

  const [cliquesRow] = await db.select({ total: sql<number>`count(*)` }).from(paymentLinkClicks).where(eq(paymentLinkClicks.linkId, linkId));
  const [iniciadosRow] = await db.select({ total: sql<number>`count(*)` }).from(linkPayments).where(eq(linkPayments.paymentLinkId, linkId));
  const [pagosRow] = await db.select({ total: sql<number>`count(*)` })
    .from(linkPayments).where(and(eq(linkPayments.paymentLinkId, linkId), eq(linkPayments.status, 'paid')));

  const receitaPorPlano = await db.select({
    planId: linkPlans.id,
    planoNome: linkPlans.name,
    receitaCents: sql<number>`coalesce(sum(${linkPayments.grossAmountCents} - ${linkPayments.discountCents}), 0)`,
    pagamentos: sql<number>`count(${linkPayments.id})`,
  })
    .from(linkPlans)
    .leftJoin(linkPayments, and(
      eq(linkPayments.planId, linkPlans.id),
      eq(linkPayments.paymentLinkId, linkId),
      eq(linkPayments.status, 'paid'),
    ))
    .where(eq(linkPlans.linkId, linkId))
    .groupBy(linkPlans.id, linkPlans.name);

  return {
    cliques: Number(cliquesRow?.total ?? 0),
    checkoutsIniciados: Number(iniciadosRow?.total ?? 0),
    pagos: Number(pagosRow?.total ?? 0),
    receitaPorPlano: receitaPorPlano.map((r) => ({ ...r, receitaCents: Number(r.receitaCents), pagamentos: Number(r.pagamentos) })),
  };
}
