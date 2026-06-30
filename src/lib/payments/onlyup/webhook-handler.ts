import { db } from '@/db/client';
import { processCobrancaWebhook } from '@/services/cobranca';
import { processTransferEvent } from '@/services/webhook';
import { NotFoundError } from '@/lib/errors';
import { parseOnlyUpEvent } from './webhook';

/**
 * Processa o corpo (já autenticado por header customizado na rota) de um webhook OnlyUp.
 * Mesma lógica do GGPix handler: PIX_IN → processCobrancaWebhook, PIX_OUT → processTransferEvent.
 * Sempre responde 200 para evitar retries infinitos.
 */
export async function handleOnlyUpWebhook(rawBody: string): Promise<Response> {
  const ev = parseOnlyUpEvent(rawBody);
  console.log('[onlyup-webhook]', {
    parsed: !!ev,
    externalId: ev?.externalId,
    type: ev?.type,
    status: ev?.status,
  });

  if (ev && ev.externalId) {
    const providerEventId = `${ev.providerRef || ev.externalId}:${ev.status}`;
    try {
      if (ev.type === 'PIX_IN') {
        const r = await processCobrancaWebhook(db, {
          providerEventId,
          externalId: ev.externalId,
          status: ev.status === 'paid' ? 'PAID' : ev.status,
          contraparte: ev.counterparty?.name ?? undefined,
        });
        // saque automático: varre o saldo se a regra do usuário estiver ativa (best-effort).
        if (r.creditedUserId) {
          const { pix } = await import('@/lib/payments/instance');
          const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
          await maybeAutoWithdraw(db, pix, r.creditedUserId);
        }
        // retoma fluxo do bot parado em wait_payment, se a cobrança veio de um fluxo.
        try {
          const { resumeAfterPayment } = await import('@/services/flow/resume-payment');
          await resumeAfterPayment(db, ev.externalId);
        } catch (e) {
          console.error('[onlyup-webhook] resumeAfterPayment falhou', e);
        }
        // entrega da venda do funil, se a cobrança veio de um funil. Nunca quebra o ack.
        try {
          const { fulfillPaidSale } = await import('@/services/funnels/funnel-fulfillment.service');
          await fulfillPaidSale(db, ev.externalId);
        } catch (e) {
          console.error('[onlyup-webhook] fulfillPaidSale falhou', e);
        }
        // entrega de link de pagamento com digital delivery. Nunca quebra o ack.
        try {
          const { sendDeliveryIfEnabled } = await import('@/services/payment-link');
          await sendDeliveryIfEnabled(db, ev.externalId);
        } catch (e) {
          console.error('[onlyup-webhook] sendDeliveryIfEnabled falhou', e);
        }
      } else if (ev.status === 'paid' || ev.status === 'failed' || ev.status === 'canceled') {
        // PIX_OUT terminal — pending não altera estado.
        await processTransferEvent(db, {
          providerEventId,
          transacaoId: ev.externalId,
          // Map canceled → 'failed' because processTransferEvent only accepts 'success' | 'failed'.
          status: ev.status === 'paid' ? 'success' : 'failed',
          providerRef: ev.providerRef || undefined,
        });
      }
    } catch (err) {
      if (err instanceof NotFoundError) {
        console.warn('[onlyup-webhook] entidade não encontrada', err);
      } else {
        console.error('[onlyup-webhook] erro inesperado', err);
      }
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
