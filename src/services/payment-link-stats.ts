import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, linkPayments, paymentLinkClicks } from '@/db/schema';

export interface ResumoLinksView {
  totalLinks: number;
  ativos: number;
  receitaTotalCents: number;
  cliquesTotais: number;
  taxaConversaoPct: number;
}

/** Estatísticas agregadas de todos os links de pagamento de um usuário — usadas na
 *  listagem `/app/links` (receita total, taxa de conversão clique->pagamento).
 *  Nunca fabrica valores: sem cliques, `taxaConversaoPct` é 0 (nunca NaN/Infinity). */
export async function resumoLinks(db: DB, userId: string): Promise<ResumoLinksView> {
  const links = await db.select({ id: paymentLinks.id, status: paymentLinks.status }).from(paymentLinks).where(eq(paymentLinks.userId, userId));
  if (links.length === 0) return { totalLinks: 0, ativos: 0, receitaTotalCents: 0, cliquesTotais: 0, taxaConversaoPct: 0 };

  const linkIds = links.map((l) => l.id);
  const ativos = links.filter((l) => l.status === 'active').length;

  const [receita] = await db.select({ total: sql<number>`coalesce(sum(${linkPayments.grossAmountCents} - ${linkPayments.discountCents}), 0)` })
    .from(linkPayments).where(and(inArray(linkPayments.paymentLinkId, linkIds), eq(linkPayments.status, 'paid')));

  const [pagos] = await db.select({ total: sql<number>`count(*)` })
    .from(linkPayments).where(and(inArray(linkPayments.paymentLinkId, linkIds), eq(linkPayments.status, 'paid')));

  const [cliques] = await db.select({ total: sql<number>`count(*)` })
    .from(paymentLinkClicks).where(inArray(paymentLinkClicks.linkId, linkIds));

  const cliquesTotais = Number(cliques?.total ?? 0);
  const pagosTotal = Number(pagos?.total ?? 0);
  const taxaConversaoPct = cliquesTotais > 0 ? Math.round((pagosTotal / cliquesTotais) * 1000) / 10 : 0;

  return {
    totalLinks: links.length,
    ativos,
    receitaTotalCents: Number(receita?.total ?? 0),
    cliquesTotais,
    taxaConversaoPct,
  };
}
