import { eq, and, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { cardCobrancas } from '@/db/schema';
import { creditCashIn } from '@/services/ledger';

/** Soma do líquido das vendas no cartão que o vendedor já fez mas ainda não pode sacar
 *  (Saldo Pendente).
 *
 *  Inclui `confirmed`, não só `received`: `confirmed` é "o comprador pagou e a compra foi
 *  aprovada pela adquirente", e a Asaas só emite PAYMENT_RECEIVED (→ `received`) na
 *  liquidação, que sem antecipação é D+32. Contar só `received` fazia uma venda paga hoje
 *  sumir de TODAS as telas por um mês — não entrava no extrato (isso só acontece na
 *  liberação) nem no saldo pendente. `released_at` continua sendo o corte: depois de
 *  liberado o dinheiro já está no saldo disponível e contá-lo aqui seria contagem dupla. */
export async function getSaldoPendenteCartao(db: AnyDb, userId: string): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${cardCobrancas.liquidoCents}), 0)`.mapWith(Number) })
    .from(cardCobrancas)
    .where(and(
      eq(cardCobrancas.userId, userId),
      inArray(cardCobrancas.status, ['confirmed', 'received']),
      isNull(cardCobrancas.releasedAt),
    ));
  return r?.s ?? 0;
}

/** Libera as cobranças de cartão cujo hold venceu: claim atômico por linha (evita corrida
 *  com chargeback e dupla execução), depois credita via creditCashIn (idempotente por
 *  `cardcob:<id>`). Retorna quantas foram efetivamente liberadas. */
export async function liberarSaldoCartaoVencido(db: DB, now: Date = new Date()): Promise<{ liberadas: number }> {
  const candidatas = await db.select({ id: cardCobrancas.id })
    .from(cardCobrancas)
    .where(and(
      eq(cardCobrancas.status, 'received'),
      isNull(cardCobrancas.releasedAt),
      lte(cardCobrancas.availableAt, now),
    ));

  let liberadas = 0;
  for (const c of candidatas) {
    const liberada = await db.transaction(async (tx) => {
      // claim atômico: só uma execução ganha; se chargeback flipou o status, não claima.
      const claimed = await tx.update(cardCobrancas)
        .set({ releasedAt: new Date() })
        .where(and(
          eq(cardCobrancas.id, c.id),
          eq(cardCobrancas.status, 'received'),
          isNull(cardCobrancas.releasedAt),
        ))
        .returning();
      if (claimed.length === 0) return null;
      const cob = claimed[0];
      await creditCashIn(tx, {
        userId: cob.userId,
        idempotencyKey: `cardcob:${cob.id}`,
        valorBaseCents: cob.valorCents,
        taxaCents: cob.taxaCents,
        custoGatewayCents: cob.custoGatewayCents,
        provider: 'asaas',
        contraparte: cob.payerName,
        providerRef: cob.asaasPaymentId ?? `cardcob:${cob.id}`,
      });
      return cob;
    });

    if (!liberada) continue;
    liberadas++;

    // Fora da transação e best-effort: o dinheiro já está creditado, e falha de push não
    // pode fazer o cron reprocessar (o claim atômico já consumiu a linha). Sem isto o saldo
    // do cartão aparecia no extrato sem nenhum aviso ao vendedor.
    const { notificarEPush } = await import('@/services/notificacoes');
    const { formatBRL } = await import('@/domain/money');
    await notificarEPush(db, liberada.userId, {
      tipo: 'card_saldo_liberado',
      titulo: 'Saldo do cartão liberado',
      mensagem:
        `${formatBRL(liberada.liquidoCents)} da venda no cartão de ${liberada.payerName} ` +
        `já está no seu saldo disponível.`,
    });
  }
  return { liberadas };
}
