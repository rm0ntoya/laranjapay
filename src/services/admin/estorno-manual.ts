import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cardCobrancas, transacoes } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import { debitEstorno } from '@/services/ledger';
import { walletFromProvider } from '@/lib/payments/types';

/** Estorno manual pelo admin — "o comprador pediu o dinheiro de volta no banco".
 *
 *  Existe porque nem todo estorno chega como webhook: o comprador contesta direto no emissor,
 *  o dinheiro é retirado da conta da adquirente, e o LaranjaPay só fica sabendo por fora. Sem
 *  isto, o vendedor continuaria com um saldo que não é mais dele.
 *
 *  Regras que valem nos dois tipos (venda no cartão e transação avulsa):
 *  - o saldo PODE ficar negativo. Se o vendedor já sacou, a dívida fica registrada como saldo
 *    negativo — recusar o débito deixaria dinheiro de terceiro na conta dele;
 *  - se o valor ainda não foi liberado, não há o que debitar: basta impedir a liberação
 *    futura, e o valor some do saldo pendente;
 *  - idempotente por chave determinística: repetir o estorno não debita duas vezes.
 */

export interface EstornoManualResult {
  /** Quanto saiu do saldo disponível agora (0 quando o valor ainda estava retido). */
  debitadoCents: number;
  /** Quanto deixou de ser liberado no futuro (0 quando já tinha sido creditado). */
  canceladoPendenteCents: number;
  saldoAntesCents: number;
  saldoDepoisCents: number;
  userId: string;
}

/** Estorna uma venda no CARTÃO.
 *
 *  Marcar `status = 'chargeback'` é o que bloqueia a liberação futura, e não é um efeito
 *  colateral: `liberarSaldoCartaoVencido` só claima linhas com `status = 'received'`, e
 *  `processCardWebhook` ignora um PAYMENT_RECEIVED que chegue depois de estorno/chargeback.
 *  Ou seja, mesmo que a Asaas mande a liquidação depois, o dinheiro não é liberado. Pela
 *  mesma razão o valor sai do saldo pendente: `getSaldoPendenteCartao` só soma
 *  `confirmed`/`received`. */
export async function estornarVendaCartao(
  db: DB,
  args: { cardCobrancaId: string; motivo?: string },
): Promise<EstornoManualResult> {
  return db.transaction(async (tx) => {
    // FOR UPDATE serializa contra o cron de liberação (card-balance-release), que é um
    // segundo writer na mesma linha. Sem o lock, o cron poderia creditar entre a leitura e a
    // escrita daqui e o crédito ficaria sem reversa — perda financeira silenciosa.
    const [cob] = await tx
      .select()
      .from(cardCobrancas)
      .where(eq(cardCobrancas.id, args.cardCobrancaId))
      .for('update');
    if (!cob) throw new NotFoundError('venda no cartão não encontrada');

    if (cob.status === 'chargeback' || cob.status === 'refunded') {
      throw new DomainError('esta venda já foi estornada', 'ALREADY_REVERSED');
    }
    if (cob.status === 'refused') {
      throw new DomainError('venda recusada não tem saldo a estornar', 'NOT_REVERSIBLE');
    }

    const { getSaldo } = await import('@/services/ledger');
    const saldoAntesCents = await getSaldo(tx, cob.userId);

    // O crédito só existe depois que o cron liberou (idempotencyKey `cardcob:<id>`). Se ele
    // não existe, o dinheiro nunca chegou ao saldo e não há o que debitar.
    const [credito] = await tx
      .select({ id: transacoes.id })
      .from(transacoes)
      .where(eq(transacoes.idempotencyKey, `cardcob:${cob.id}`));

    let debitadoCents = 0;
    let canceladoPendenteCents = 0;

    if (credito) {
      const r = await debitEstorno(tx, {
        userId: cob.userId,
        wallet: 'asaas',
        cents: cob.liquidoCents,
        idempotencyKey: `cardrev:${cob.id}`,
        contraparte: cob.payerName,
      });
      if (r.debited) debitadoCents = cob.liquidoCents;
    } else {
      canceladoPendenteCents = cob.liquidoCents;
    }

    await tx
      .update(cardCobrancas)
      .set({ status: 'chargeback' })
      .where(eq(cardCobrancas.id, cob.id));

    return {
      debitadoCents,
      canceladoPendenteCents,
      saldoAntesCents,
      saldoDepoisCents: await getSaldo(tx, cob.userId),
      userId: cob.userId,
    };
  });
}

/** Estorna uma TRANSAÇÃO já creditada (Pix, boleto, etc.).
 *
 *  Diferente do cartão, aqui o dinheiro sempre já está no saldo — uma transação `cash_in`
 *  completed é, por definição, dinheiro creditado. */
export async function estornarTransacao(
  db: DB,
  args: { transacaoId: string; motivo?: string },
): Promise<EstornoManualResult> {
  return db.transaction(async (tx) => {
    const [t] = await tx.select().from(transacoes).where(eq(transacoes.id, args.transacaoId));
    if (!t) throw new NotFoundError('transação não encontrada');
    if (t.direcao !== 'cash_in') {
      throw new DomainError('só entradas podem ser estornadas', 'NOT_REVERSIBLE');
    }
    if (t.estado !== 'completed') {
      throw new DomainError('só transações concluídas podem ser estornadas', 'NOT_REVERSIBLE');
    }

    const { getSaldo } = await import('@/services/ledger');
    const saldoAntesCents = await getSaldo(tx, t.userId);

    // Debita o LÍQUIDO: é o que efetivamente entrou no saldo do vendedor. A taxa já foi
    // receita da plataforma e não é devolvida ao comprador por este caminho.
    const cents = t.liquidoCents;
    if (cents <= 0) {
      throw new DomainError('transação sem valor líquido a estornar', 'NOT_REVERSIBLE');
    }

    const r = await debitEstorno(tx, {
      userId: t.userId,
      wallet: walletFromProvider(t.provider),
      cents,
      idempotencyKey: `adminrev:${t.id}`,
      contraparte: t.contraparte ?? 'Estorno solicitado pelo comprador',
    });
    if (!r.debited) throw new DomainError('esta transação já foi estornada', 'ALREADY_REVERSED');

    return {
      debitadoCents: cents,
      canceladoPendenteCents: 0,
      saldoAntesCents,
      saldoDepoisCents: await getSaldo(tx, t.userId),
      userId: t.userId,
    };
  });
}

/** Aviso ao vendedor, fora da transação e best-effort — o débito já está commitado e falha de
 *  push/SMTP não pode desfazê-lo nem derrubar a resposta do admin. */
export async function avisarEstornoManual(
  db: DB,
  userId: string,
  r: { debitadoCents: number; canceladoPendenteCents: number; saldoDepoisCents: number },
): Promise<void> {
  try {
    const { formatBRL } = await import('@/domain/money');
    const { notificarEPush } = await import('@/services/notificacoes');

    const valor = formatBRL(r.debitadoCents > 0 ? r.debitadoCents : r.canceladoPendenteCents);
    const base =
      r.debitadoCents > 0
        ? `O comprador solicitou o estorno da compra junto ao banco. ${valor} foi debitado do seu saldo.`
        : `O comprador solicitou o estorno da compra junto ao banco. ${valor} foi cancelado e não será liberado no seu saldo.`;
    const alertaNegativo =
      r.saldoDepoisCents < 0
        ? ` Como o valor já havia sido sacado, seu saldo ficou negativo em ${formatBRL(Math.abs(r.saldoDepoisCents))}.`
        : '';

    await notificarEPush(db, userId, {
      tipo: 'estorno_comprador',
      titulo: 'Venda estornada pelo comprador',
      mensagem: base + alertaNegativo,
    });
  } catch (e) {
    console.error('[estorno-manual] aviso ao vendedor falhou', e);
  }
}
