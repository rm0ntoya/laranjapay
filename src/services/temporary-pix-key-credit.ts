import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webhookEventos, temporaryPixKeys, temporaryPixKeyReceipts, transacoes } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { creditCashIn } from '@/services/ledger';
import { getTempPixKeyFeeSchedule } from '@/services/fee';
import { cashInFace } from '@/domain/fee/fee-engine';

export interface TemporaryPixKeyPaymentArgs {
  providerEventId: string;
  paymentId: string;
  pixTransactionId: string;
}

/** Classifica o recebimento conforme a janela da chave no momento da liquidação (spec §9.3):
 *  antes da expiração lógica = dentro da janela; depois, mas a chave ainda não foi excluída
 *  no Asaas = "grace" (exclusão é assíncrona); depois de já excluída = tardio, mas AINDA
 *  creditado ao usuário original (política CREDIT_ORIGINAL_USER — única implementada). */
function classify(effectiveAt: Date, expiresAt: Date | null, deletedAt: Date | null): 'VALID_IN_WINDOW' | 'VALID_DURING_DELETION_GRACE' | 'LATE_AFTER_EXPIRATION' {
  if (!expiresAt || effectiveAt <= expiresAt) return 'VALID_IN_WINDOW';
  if (!deletedAt) return 'VALID_DURING_DELETION_GRACE';
  return 'LATE_AFTER_EXPIRATION';
}

/** Processa um pagamento PIX recebido diretamente numa EVP do pool (spec §8.5). Roteado
 *  pelo webhook global — chamado só quando o Payment NÃO tem externalReference conhecida
 *  (cobrança/boleto/link já são tratados antes desta função no webhook-handler).
 *
 *  Idempotência em 3 camadas (spec §8.6), igual ao padrão de processCobrancaWebhook:
 *  1. webhook_eventos (providerEventId) — dedupe do evento, na MESMA transação do crédito.
 *  2. provider_transaction_id / end_to_end_id únicos em temporary_pix_key_receipts.
 *  3. idempotencyKey único no ledger (dentro de creditCashIn). */
export async function processTemporaryPixKeyPayment(
  db: DB, asaas: AsaasAddressKeysClient, args: TemporaryPixKeyPaymentArgs,
): Promise<{ processed: boolean; creditedUserId?: string; netAmountCents?: number; payerName?: string }> {
  const transaction = await asaas.getPixTransaction(args.pixTransactionId);

  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: args.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    if (transaction.type !== 'CREDIT' || transaction.originType !== 'ADDRESS_KEY' || transaction.status !== 'DONE') {
      return { processed: true };
    }
    if (!transaction.addressKey) return { processed: true };
    const addressKey = transaction.addressKey; // narrowed p/ string — usado em closures abaixo, onde o TS não propaga a narrow de `transaction.addressKey`

    const [key] = await tx.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.pixKey, addressKey));

    const grossAmountCents = Math.round(transaction.value * 100);
    // Custo REAL da Asaas nesta transação — só bookkeeping de margem, nunca descontado do usuário.
    const providerFeeCents = Math.round(transaction.chargedFeeValue * 100);
    const effectiveAt = transaction.effectiveDate ? new Date(transaction.effectiveDate) : new Date();

    // Pagador real (extrato "igual banco"): a Asaas manda em externalAccount pra CREDIT.
    const payerName = transaction.externalAccount?.name ?? null;
    const payerBank = transaction.externalAccount?.ispbName ?? null;
    const contraparte = payerName ? (payerBank ? `${payerName} · ${payerBank}` : payerName) : undefined;

    // Tarifa da PLATAFORMA (schedule dedicado, Task 2b) — repassada ao usuário. É ISSO que
    // define netAmountCents, não o custo real da Asaas acima.
    const feeSchedule = await getTempPixKeyFeeSchedule(tx);
    let platformFeeCents: number;
    let netAmountCents: number;
    try {
      const r = cashInFace(grossAmountCents, feeSchedule);
      platformFeeCents = r.feeCents;
      netAmountCents = r.netCreditCents;
    } catch {
      // Pix muito pequeno (ex.: R$0,01): a tarifa fixa sozinha já superaria o bruto
      // (cashInFace lança MIN_CASH_IN_INVALID). Decisão: não cobrar tarifa nesse caso —
      // credita o bruto inteiro. Caminho esperado pra valores ínfimos, não um erro.
      platformFeeCents = 0;
      netAmountCents = grossAmountCents;
    }

    // Registra um receipt ORPHAN_KEY não atribuível a nenhum usuário — cobre tanto "chave
    // desconhecida" quanto "chave existe mas ainda não foi entregue a ninguém" (ver abaixo).
    // Em ambos os casos o dinheiro caiu na conta Asaas da plataforma sem dono local; o receipt
    // é o que garante rastro de auditoria (nunca dropar silenciosamente).
    async function recordUnattributedOrphanReceipt(temporaryPixKeyId: string | undefined, logMessage: string) {
      await tx.insert(temporaryPixKeyReceipts).values({
        providerTransactionId: transaction.id, endToEndId: transaction.endToEndIdentifier,
        temporaryPixKeyId,
        addressKey, grossAmountCents, providerFeeCents, platformFeeCents, netAmountCents,
        effectiveAt, classification: 'ORPHAN_KEY', rawTransaction: transaction,
      }).onConflictDoNothing({ target: temporaryPixKeyReceipts.endToEndId });
      console.error(logMessage, addressKey);
    }

    if (!key) {
      await recordUnattributedOrphanReceipt(undefined, '[temp-pix-key-credit] Pix recebido em chave temporária desconhecida');
      return { processed: true };
    }

    const classification = classify(effectiveAt, key.expiresAt, key.deletedAt);
    const userId = key.assignedUserId;
    if (!userId) {
      // Real e legal (CHECK temp_keys_assigned_fields_consistent): chave em CREATING/ACTIVATING/
      // AVAILABLE/ERROR ainda não foi entregue a ninguém. Um pagador pode digitar a EVP crua
      // manualmente e mandar um Pix pra ela enquanto está AVAILABLE no pool — não há usuário
      // pra creditar, mas o dinheiro entrou de verdade: precisa de receipt + log, não silêncio.
      await recordUnattributedOrphanReceipt(key.id, '[temp-pix-key-credit] Pix recebido em chave temporária existente mas ainda não atribuída a nenhum usuário');
      return { processed: true };
    }

    const [receipt] = await tx.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: transaction.id, endToEndId: transaction.endToEndIdentifier,
      temporaryPixKeyId: key.id, temporaryPixSessionId: key.assignedSessionId, userId,
      addressKey, grossAmountCents, providerFeeCents, platformFeeCents, netAmountCents,
      effectiveAt, classification, rawTransaction: transaction,
    }).onConflictDoNothing({ target: temporaryPixKeyReceipts.endToEndId }).returning();
    if (!receipt) return { processed: false }; // já existia (retry de webhook) — sem crédito duplicado

    await creditCashIn(tx, {
      userId, idempotencyKey: `tmppix:${transaction.endToEndIdentifier}`,
      valorBaseCents: grossAmountCents, taxaCents: platformFeeCents, custoGatewayCents: providerFeeCents,
      provider: 'asaas', providerRef: transaction.id, contraparte,
    });

    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes)
      .where(eq(transacoes.idempotencyKey, `tmppix:${transaction.endToEndIdentifier}`));
    if (createdTx) {
      await tx.update(temporaryPixKeyReceipts).set({ transacaoId: createdTx.id }).where(eq(temporaryPixKeyReceipts.id, receipt.id));
    }

    return { processed: true, creditedUserId: userId, netAmountCents, payerName: payerName ?? undefined };
  });
}
