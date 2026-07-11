import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webhookEventos, transacoes, apiApps, users } from '@/db/schema';
import { creditCashIn, completeCashOut, reverseCashOut } from '@/services/ledger';
import { criarNotificacao } from '@/services/notificacoes';
import { enqueueWebhook } from '@/services/webhook-delivery';
import { DomainError } from '@/lib/errors';
import { formatBRL } from '@/domain/money';

export interface PaymentEvent {
  providerEventId: string; idempotencyKey: string; userId: string;
  valorBaseCents: number; taxaCents: number; custoGatewayCents: number; contraparte?: string; providerRef?: string;
  provider?: 'onlyup' | 'ggpix';
}

/** Cash-in confirmado pelo PSP. Idempotente em dois níveis: dedupe do evento + unique da transação. */
export async function processPaymentEvent(db: DB, ev: PaymentEvent): Promise<{ processed: boolean }> {
  const result = await db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false as const }; // evento já visto

    await creditCashIn(tx, {
      userId: ev.userId, idempotencyKey: ev.idempotencyKey,
      valorBaseCents: ev.valorBaseCents, taxaCents: ev.taxaCents,
      custoGatewayCents: ev.custoGatewayCents, provider: ev.provider ?? 'onlyup',
      contraparte: ev.contraparte, providerRef: ev.providerRef,
    });

    await criarNotificacao(tx, ev.userId, {
      tipo: 'pix_recebido',
      titulo: 'PIX recebido',
      mensagem: `Você recebeu um PIX de ${formatBRL(ev.valorBaseCents)}.`,
    });

    // Enqueue webhook for API app if this cash-in belongs to one
    const [txRow] = await tx.select({
      apiAppId: transacoes.apiAppId,
      externalId: transacoes.externalId,
      valorBaseCents: transacoes.valorBaseCents,
      liquidoCents: transacoes.liquidoCents,
    }).from(transacoes).where(eq(transacoes.idempotencyKey, ev.idempotencyKey));

    if (txRow?.apiAppId) {
      const [app] = await tx.select({ webhookUrl: apiApps.webhookUrl })
        .from(apiApps).where(eq(apiApps.id, txRow.apiAppId));
      if (app?.webhookUrl) {
        await enqueueWebhook(tx as unknown as DB, txRow.apiAppId, 'cashin.confirmed', {
          externalId: txRow.externalId,
          valorBaseCents: txRow.valorBaseCents,
          liquidoCents: txRow.liquidoCents,
          contraparte: ev.contraparte,
          providerRef: ev.providerRef,
        }, app.webhookUrl);
      }
    }

    const [u] = await tx.select({ email: users.email, fullName: users.fullName, username: users.username })
      .from(users).where(eq(users.id, ev.userId));

    return { processed: true as const, email: u?.email, fullName: u?.fullName ?? u?.username ?? 'Usuário' };
  });

  if (result.processed && result.email) {
    try {
      const { sendTransferReceivedEmail } = await import('@/lib/email/send');
      await sendTransferReceivedEmail(result.email, result.fullName, ev.valorBaseCents / 100, ev.contraparte);
    } catch (err) {
      console.error('[processPaymentEvent] falha ao enviar email de PIX recebido', String(err));
    }
  }

  // Push (formalização 2026-07-11) — fora da transação, mesmo motivo de processTransferEvent
  // abaixo: chamada HTTP externa não deve segurar conexão nem arriscar rollback do crédito já real.
  if (result.processed) {
    try {
      const titulo = 'PIX recebido';
      const mensagem = `Você recebeu um PIX de ${formatBRL(ev.valorBaseCents)}.`;
      const { sendPushToUser } = await import('@/services/push');
      await sendPushToUser(db, ev.userId, titulo, mensagem);
      const { sendWebPushToUser } = await import('@/services/web-push');
      await sendWebPushToUser(db, ev.userId, titulo, mensagem);
    } catch (err) {
      console.error('[processPaymentEvent] push falhou', String(err));
    }
  }

  return { processed: result.processed };
}

export interface TransferEvent {
  providerEventId: string; transacaoId: string; status: 'success' | 'failed'; providerRef?: string;
}

/** Confirmação de cash-out. Idempotente via dedupe do evento. */
export async function processTransferEvent(db: DB, ev: TransferEvent): Promise<{ processed: boolean }> {
  const result = await db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId, transacaoId: ev.transacaoId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false as const };

    const [transacao] = await tx.select({
      userId: transacoes.userId,
      apiAppId: transacoes.apiAppId,
      externalId: transacoes.externalId,
      valorBaseCents: transacoes.valorBaseCents,
      liquidoCents: transacoes.liquidoCents,
    }).from(transacoes).where(eq(transacoes.id, ev.transacaoId));
    if (!transacao) throw new DomainError('transação não encontrada', 'TRANSACAO_NOT_FOUND');

    if (ev.status === 'success') {
      await completeCashOut(tx, ev.transacaoId, ev.providerRef ?? '');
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

    // Enqueue webhook for API app if this cash-out belongs to one
    if (transacao.apiAppId) {
      const [app] = await tx.select({ webhookUrl: apiApps.webhookUrl })
        .from(apiApps).where(eq(apiApps.id, transacao.apiAppId));
      if (app?.webhookUrl) {
        const event = ev.status === 'success' ? 'cashout.confirmed' : 'cashout.failed';
        await enqueueWebhook(tx as unknown as DB, transacao.apiAppId, event, {
          transacaoId: ev.transacaoId,
          externalId: transacao.externalId,
          valorBaseCents: transacao.valorBaseCents,
          liquidoCents: transacao.liquidoCents,
          providerRef: ev.providerRef,
          status: ev.status,
        }, app.webhookUrl);
      }
    }

    return { processed: true as const, userId: transacao.userId, valorBaseCents: transacao.valorBaseCents };
  });

  // Push notification (Plano 4, Task 0.6) — deliberadamente FORA da transação: sendPushToUser
  // faz uma chamada HTTP externa (Expo), que não deve segurar uma conexão de transação aberta
  // nem arriscar dar rollback no cash-out (crédito/débito de saldo já real) se a Expo falhar.
  // Envolvido em try/catch pelo mesmo motivo de notifyCobrancaPaid em cobranca.ts: push falho
  // nunca pode propagar e quebrar o processamento do webhook.
  if (result.processed) {
    try {
      const titulo = ev.status === 'success' ? 'PIX enviado' : 'PIX não concluído';
      const mensagem = ev.status === 'success'
        ? `Seu PIX de ${formatBRL(result.valorBaseCents)} foi concluído`
        : 'Seu PIX falhou — valor devolvido ao saldo';
      const { sendPushToUser } = await import('@/services/push');
      await sendPushToUser(db, result.userId, titulo, mensagem);
      const { sendWebPushToUser } = await import('@/services/web-push');
      await sendWebPushToUser(db, result.userId, titulo, mensagem);
    } catch (e) {
      console.error('[processTransferEvent] push falhou', e);
    }
  }

  return { processed: result.processed };
}
