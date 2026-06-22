import { eq, and, lte } from 'drizzle-orm';
import type { AnyDb } from '@/services/ledger';
import { affiliateCommissions, affiliateConversions, transacoes, feeConfig } from '@/db/schema';

/**
 * Lê `commission_release_days` da config global de `fee_config`. Campo independente do
 * shape de `FeeConfig` (Tasks 0.1/0.2) — não usa `getGlobalFeeConfig` para não acoplar
 * essa config de afiliado/saque ao tipo de taxas cash-in/cash-out.
 */
export async function getCommissionReleaseDays(db: AnyDb): Promise<number> {
  const [r] = await db.select({ commissionReleaseDays: feeConfig.commissionReleaseDays })
    .from(feeConfig).where(eq(feeConfig.id, 'global'));
  return r?.commissionReleaseDays ?? 30;
}

/**
 * Libera comissões `pendente` cuja transação atingiu `releaseDays` dias e não foi
 * estornada: status -> 'disponivel', available_at = now(). Se a conversão do indicado
 * tiver needsReview=true, a comissão é marcada/mantida como 'em_analise' em vez de
 * liberada (mesmo lookup usado em `gerarComissaoSeIndicado`). Comissões cuja transação
 * foi estornada não são liberadas (permanecem como estão).
 *
 * Retorna a contagem de comissões que efetivamente transicionaram para 'disponivel'.
 */
export async function liberarComissoesVencidas(db: AnyDb, args: { releaseDays: number }): Promise<{ liberadas: number }> {
  const cutoff = new Date(Date.now() - args.releaseDays * 24 * 60 * 60 * 1000);

  const candidatas = await db.select({
    id: affiliateCommissions.id,
    referredUserId: affiliateCommissions.referredUserId,
    transacaoCreatedAt: transacoes.createdAt,
    estornada: transacoes.estornada,
  })
    .from(affiliateCommissions)
    .innerJoin(transacoes, eq(affiliateCommissions.transactionId, transacoes.id))
    .where(and(
      eq(affiliateCommissions.status, 'pendente'),
      lte(transacoes.createdAt, cutoff),
    ));

  let liberadas = 0;
  for (const c of candidatas) {
    if (c.estornada) continue; // transação estornada: não libera, mantém pendente

    const [conversion] = await db.select({ needsReview: affiliateConversions.needsReview })
      .from(affiliateConversions).where(eq(affiliateConversions.referredUserId, c.referredUserId));
    const needsReview = conversion?.needsReview ?? false;

    if (needsReview) {
      await db.update(affiliateCommissions).set({ status: 'em_analise', updatedAt: new Date() })
        .where(eq(affiliateCommissions.id, c.id));
      continue;
    }

    await db.update(affiliateCommissions).set({
      status: 'disponivel', availableAt: new Date(), updatedAt: new Date(),
    }).where(eq(affiliateCommissions.id, c.id));
    liberadas++;
  }

  return { liberadas };
}
