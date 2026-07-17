import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webhookEventos, efiPixKeys, efiPixKeyReceipts, transacoes } from '@/db/schema';
import type { EfiWebhookPixEntry } from '@/lib/payments/efi/webhook';
import { creditCashIn } from '@/services/ledger';
import { getEfiPixKeyFeeSchedule } from '@/services/fee';
import { cashInFace } from '@/domain/fee/fee-engine';

/** Classifica o recebimento conforme a janela da chave no momento da liquidação — MESMA
 *  lógica do sistema Asaas (spec §9.3): dentro da janela lógica; depois mas ainda não
 *  excluída = grace; depois de excluída = tardio mas AINDA creditado ao dono original. */
function classify(effectiveAt: Date, expiresAt: Date | null, deletedAt: Date | null): 'VALID_IN_WINDOW' | 'VALID_DURING_DELETION_GRACE' | 'LATE_AFTER_EXPIRATION' {
  if (!expiresAt || effectiveAt <= expiresAt) return 'VALID_IN_WINDOW';
  if (!deletedAt) return 'VALID_DURING_DELETION_GRACE';
  return 'LATE_AFTER_EXPIRATION';
}

export interface EfiCreditResult {
  processed: boolean;
  creditedUserId?: string;
  netAmountCents?: number;
}

/** Processa UM Pix recebido numa EVP temporária da Efí (uma entrada do payload de webhook).
 *
 *  Idempotência em 3 camadas, espelhando processTemporaryPixKeyPayment (Asaas):
 *   1. webhook_eventos (`efi:<endToEndId>`) — dedupe do evento, na MESMA transação do crédito.
 *   2. provider_transaction_id / end_to_end_id ÚNICOS em efi_pix_key_receipts.
 *   3. idempotencyKey único no ledger (`efipix:<endToEndId>`, dentro de creditCashIn).
 *
 *  O valor bruto vem EXCLUSIVAMENTE do `amountCents` já convertido do `valor` real do webhook
 *  (Math.round(Number(valor)*100), em parseEfiWebhook) — nunca de qualquer outra fonte. */
export async function processEfiPixKeyPayment(db: DB, entry: EfiWebhookPixEntry): Promise<EfiCreditResult> {
  // endToEndId é a chave de idempotência primária; txid como fallback só se e2e vier vazio
  // (não deveria num Pix real). Sem NENHUM dos dois o parser já descarta a entrada.
  const endToEndId = entry.endToEndId || entry.txid;
  const providerTransactionId = entry.txid || entry.endToEndId;
  if (!endToEndId) return { processed: false };

  const grossAmountCents = entry.amountCents;
  // valor não-positivo (0 ou negativo) nunca credita — só registraria ruído. Guard defensivo:
  // parseEfiWebhook já zera negativos, mas 0 chegaria aqui.
  if (grossAmountCents <= 0) return { processed: false };
  const effectiveAt = entry.horario ? new Date(entry.horario) : new Date();

  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: `efi:${endToEndId}` })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    const [key] = await tx.select().from(efiPixKeys).where(eq(efiPixKeys.providerKeyId, entry.chave));

    // Tarifa da PLATAFORMA (schedule dedicado Efí) repassada ao usuário. Define netAmountCents.
    const feeSchedule = await getEfiPixKeyFeeSchedule(tx);
    let platformFeeCents: number;
    let netAmountCents: number;
    try {
      const r = cashInFace(grossAmountCents, feeSchedule);
      platformFeeCents = r.feeCents;
      netAmountCents = r.netCreditCents;
    } catch {
      // Pix ínfimo: tarifa fixa sozinha superaria o bruto (cashInFace lança). Não cobra —
      // credita o bruto inteiro. Caminho esperado pra valores minúsculos, não um erro.
      platformFeeCents = 0;
      netAmountCents = grossAmountCents;
    }

    async function recordOrphanReceipt(efiPixKeyId: string | undefined, logMessage: string) {
      await tx.insert(efiPixKeyReceipts).values({
        providerTransactionId, endToEndId,
        efiPixKeyId,
        addressKey: entry.chave, grossAmountCents, platformFeeCents, netAmountCents,
        effectiveAt, classification: 'ORPHAN_KEY',
        payerInfo: entry.infoPagador, rawTransaction: entry.raw,
      }).onConflictDoNothing({ target: efiPixKeyReceipts.endToEndId });
      console.error(logMessage, entry.chave);
    }

    if (!key) {
      await recordOrphanReceipt(undefined, '[efi-pix-key-credit] Pix recebido em chave temporária Efí desconhecida');
      return { processed: true };
    }

    const classification = classify(effectiveAt, key.expiresAt, key.deletedAt);
    const userId = key.assignedUserId;
    if (!userId) {
      // Chave no pool (CREATING/ACTIVATING/AVAILABLE/ERROR) ainda não entregue a ninguém, mas
      // um pagador mandou Pix pra ela. Dinheiro entrou sem dono local — receipt + log, nunca silêncio.
      await recordOrphanReceipt(key.id, '[efi-pix-key-credit] Pix recebido em chave temporária Efí existente mas ainda não atribuída');
      return { processed: true };
    }

    const [receipt] = await tx.insert(efiPixKeyReceipts).values({
      providerTransactionId, endToEndId,
      efiPixKeyId: key.id, efiPixKeySessionId: key.assignedSessionId, userId,
      addressKey: entry.chave, grossAmountCents, platformFeeCents, netAmountCents,
      effectiveAt, classification,
      payerInfo: entry.infoPagador, rawTransaction: entry.raw,
    }).onConflictDoNothing({ target: efiPixKeyReceipts.endToEndId }).returning();
    if (!receipt) return { processed: false }; // já existia (retry de webhook) — sem crédito duplicado

    await creditCashIn(tx, {
      userId, idempotencyKey: `efipix:${endToEndId}`,
      valorBaseCents: grossAmountCents, taxaCents: platformFeeCents, custoGatewayCents: 0,
      provider: 'efi', providerRef: providerTransactionId,
      contraparte: entry.infoPagador ?? undefined,
    });

    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes)
      .where(eq(transacoes.idempotencyKey, `efipix:${endToEndId}`));
    if (createdTx) {
      await tx.update(efiPixKeyReceipts).set({ transacaoId: createdTx.id }).where(eq(efiPixKeyReceipts.id, receipt.id));
    }

    return { processed: true, creditedUserId: userId, netAmountCents };
  });
}
