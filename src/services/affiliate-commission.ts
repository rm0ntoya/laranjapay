import { eq } from 'drizzle-orm';
import type { AnyDb } from '@/services/ledger';
import { affiliates, affiliateConversions, affiliateCommissions, transacoes, users, type AffiliateCommission } from '@/db/schema';
import { calcularComissao } from '@/domain/affiliate/commission';

/**
 * Gera a comissão pendente (ou em_análise) de um afiliado quando uma transação de um
 * usuário indicado chega a `completed`. Idempotente via unique(transactionId) — chamar
 * duas vezes para a mesma transação nunca duplica a comissão.
 *
 * Recebe `AnyDb` (DB ou tx em andamento) e NÃO abre transação própria: deve compor tanto
 * quando chamado de dentro de uma tx existente (ex.: creditCashIn) quanto com um DB plano
 * (ex.: completeCashOut chamado fora de uma tx).
 */
export async function gerarComissaoSeIndicado(db: AnyDb, args: { transacaoId: string }): Promise<AffiliateCommission | null> {
  const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, args.transacaoId));
  if (!tx) return null;

  const [user] = await db.select({ referredByAffiliateId: users.referredByAffiliateId })
    .from(users).where(eq(users.id, tx.userId));
  if (!user?.referredByAffiliateId) return null;

  const [affiliate] = await db.select().from(affiliates).where(eq(affiliates.id, user.referredByAffiliateId));
  if (!affiliate || affiliate.status !== 'active') return null;

  const [conversion] = await db.select({ needsReview: affiliateConversions.needsReview })
    .from(affiliateConversions).where(eq(affiliateConversions.referredUserId, tx.userId));
  const needsReview = conversion?.needsReview ?? false;

  const { marginCents, commissionCents } = calcularComissao({
    clientFeeCents: tx.taxaCents,
    supplierCostCents: tx.custoGatewayCents,
    commissionRateBps: affiliate.commissionRateBps,
  });
  if (commissionCents <= 0) return null;

  const inserted = await db.insert(affiliateCommissions).values({
    affiliateId: affiliate.id,
    referredUserId: tx.userId,
    transactionId: tx.id,
    transactionAmountCents: tx.valorBaseCents,
    clientFeeCents: tx.taxaCents,
    supplierCostCents: tx.custoGatewayCents,
    platformMarginCents: marginCents,
    commissionRateBps: affiliate.commissionRateBps,
    commissionCents,
    status: needsReview ? 'em_analise' : 'pendente',
  }).onConflictDoNothing({ target: affiliateCommissions.transactionId }).returning();

  if (inserted.length > 0) return inserted[0];

  // Conflito: já existe comissão para essa transação (chamada repetida). Retorna a existente.
  const [existing] = await db.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, tx.id));
  return existing ?? null;
}
