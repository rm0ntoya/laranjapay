import { eq, and, isNull, lte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { cardCobrancas } from '@/db/schema';
import { creditCashIn } from '@/services/ledger';

/** Soma do líquido das cobranças de cartão recebidas mas ainda não liberadas (Saldo Pendente). */
export async function getSaldoPendenteCartao(db: AnyDb, userId: string): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${cardCobrancas.liquidoCents}), 0)`.mapWith(Number) })
    .from(cardCobrancas)
    .where(and(
      eq(cardCobrancas.userId, userId),
      eq(cardCobrancas.status, 'received'),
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
    const done = await db.transaction(async (tx) => {
      // claim atômico: só uma execução ganha; se chargeback flipou o status, não claima.
      const claimed = await tx.update(cardCobrancas)
        .set({ releasedAt: new Date() })
        .where(and(
          eq(cardCobrancas.id, c.id),
          eq(cardCobrancas.status, 'received'),
          isNull(cardCobrancas.releasedAt),
        ))
        .returning();
      if (claimed.length === 0) return false;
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
      return true;
    });
    if (done) liberadas++;
  }
  return { liberadas };
}
