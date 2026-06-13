import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { webhookEventos, transacoes } from '@/src/db/schema';
import { creditCashIn, completeCashOut, reverseCashOut } from '@/src/services/ledger';
import { criarNotificacao } from '@/src/services/notificacoes';
import { DomainError } from '@/src/lib/errors';
import { formatBRL } from '@/src/domain/money';

export interface PaymentEvent {
  providerEventId: string; idempotencyKey: string; userId: string;
  valorBaseCents: number; taxaCents: number; custoBspayCents: number; contraparte?: string; bspayRef?: string;
}

/** Cash-in confirmado pelo PSP. Idempotente em dois níveis: dedupe do evento + unique da transação. */
export async function processPaymentEvent(db: DB, ev: PaymentEvent): Promise<{ processed: boolean }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false }; // evento já visto

    await creditCashIn(tx, {
      userId: ev.userId, idempotencyKey: ev.idempotencyKey,
      valorBaseCents: ev.valorBaseCents, taxaCents: ev.taxaCents,
      custoBspayCents: ev.custoBspayCents, contraparte: ev.contraparte, bspayRef: ev.bspayRef,
    });

    await criarNotificacao(tx, ev.userId, {
      tipo: 'pix_recebido',
      titulo: 'PIX recebido',
      mensagem: `Você recebeu um PIX de ${formatBRL(ev.valorBaseCents)}.`,
    });
    return { processed: true };
  });
}

export interface TransferEvent {
  providerEventId: string; transacaoId: string; status: 'success' | 'failed'; bspayRef?: string;
}

/** Confirmação de cash-out. Idempotente via dedupe do evento. */
export async function processTransferEvent(db: DB, ev: TransferEvent): Promise<{ processed: boolean }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId, transacaoId: ev.transacaoId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    const [transacao] = await tx.select({ userId: transacoes.userId }).from(transacoes).where(eq(transacoes.id, ev.transacaoId));
    if (!transacao) throw new DomainError('transação não encontrada', 'TRANSACAO_NOT_FOUND');

    if (ev.status === 'success') {
      await completeCashOut(tx, ev.transacaoId, ev.bspayRef ?? '');
      await criarNotificacao(tx, transacao.userId, {
        tipo: 'pix_enviado_concluido',
        titulo: 'PIX enviado',
        mensagem: 'Seu PIX foi concluído com sucesso.',
      });
    } else {
      await reverseCashOut(tx, ev.transacaoId);
      await criarNotificacao(tx, transacao.userId, {
        tipo: 'pix_enviado_falhou',
        titulo: 'PIX não concluído',
        mensagem: 'Seu PIX não pôde ser concluído. O valor foi devolvido ao seu saldo.',
      });
    }
    return { processed: true };
  });
}
