import { and, eq, isNull, ne } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeyReceipts, transacoes } from '@/db/schema';
import { creditCashIn } from '@/services/ledger';

/** Rede de segurança pra receipts que foram gravados mas o crédito no ledger não chegou a
 *  acontecer (ex.: processo derrubado entre o INSERT do receipt e o creditCashIn — janela
 *  estreita, mas existente, na função original em temporary-pix-key-credit.ts). Idempotente
 *  via idempotencyKey do ledger — nunca credita 2x mesmo rodando repetidamente.
 *
 *  Escopo (spec §12): NÃO compara transações Pix da Asaas com nossos registros — a API da
 *  Asaas usada neste repo não expõe listagem de transações por período (só lookup por id,
 *  já usada no webhook). Sem esse endpoint, a reconciliação "cega" não é implementável.
 *  Esta função cobre o caso de falha mais provável e detectável localmente: receipt já
 *  gravado, crédito nunca efetivado. */
export async function repairPendingCredits(db: DB): Promise<{ repaired: number; stillFailing: number }> {
  const pending = await db.select().from(temporaryPixKeyReceipts).where(and(
    isNull(temporaryPixKeyReceipts.transacaoId),
    ne(temporaryPixKeyReceipts.classification, 'ORPHAN_KEY'),
  ));

  let repaired = 0;
  let stillFailing = 0;

  for (const receipt of pending) {
    if (!receipt.userId) continue;
    try {
      // Contraparte reproduzida do rawTransaction do receipt (mesma regra do caminho
      // principal em temporary-pix-key-credit.ts).
      const raw = receipt.rawTransaction as { externalAccount?: { name?: string | null; ispbName?: string | null } } | null;
      const payerName = raw?.externalAccount?.name ?? null;
      const payerBank = raw?.externalAccount?.ispbName ?? null;
      await creditCashIn(db, {
        userId: receipt.userId, idempotencyKey: `tmppix:${receipt.endToEndId}`,
        // Usa a tarifa e o custo JÁ GRAVADOS no receipt no momento do recebimento (não
        // recalcula pelo schedule atual — o admin pode ter mudado o schedule desde então;
        // reparar tem que reproduzir o que teria sido creditado naquele momento).
        valorBaseCents: receipt.grossAmountCents, taxaCents: receipt.platformFeeCents, custoGatewayCents: receipt.providerFeeCents,
        provider: 'asaas', providerRef: receipt.providerTransactionId,
        contraparte: payerName ? (payerBank ? `${payerName} · ${payerBank}` : payerName) : undefined,
      });
      const [tx] = await db.select({ id: transacoes.id }).from(transacoes)
        .where(eq(transacoes.idempotencyKey, `tmppix:${receipt.endToEndId}`));
      if (tx) {
        await db.update(temporaryPixKeyReceipts).set({ transacaoId: tx.id }).where(eq(temporaryPixKeyReceipts.id, receipt.id));
        repaired += 1;
      } else {
        stillFailing += 1;
      }
    } catch (err) {
      console.error('[temp-pix-key-reconciliation] falha ao reparar receipt', receipt.id, err);
      stillFailing += 1;
    }
  }
  return { repaired, stillFailing };
}
