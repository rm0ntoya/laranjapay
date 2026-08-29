import { db } from '@/db/client';
import { processCobrancaWebhook } from '@/services/cobranca';
import { processTransferEvent } from '@/services/webhook';
import { NotFoundError } from '@/lib/errors';
import { parseGgpixEvent } from './webhook';

/**
 * Processa o corpo (já autenticado por HMAC na rota) de um webhook GGPix.
 *
 * - PIX_IN  -> processCobrancaWebhook (crédito de cash-in, idempotente).
 * - PIX_OUT -> processTransferEvent (conclui/estorna cash-out). externalId enviado
 *   à GGPix no cash-out é o transacaoId, então aqui ev.externalId === transacaoId.
 *
 * Dedupe: GGPix envia múltiplos webhooks por transação (PENDING depois COMPLETE) com
 * o MESMO transactionId. A chave de dedupe inclui o status (`ref:status`) para não
 * descartar o COMPLETE como se fosse repetição do PENDING — retries do mesmo status
 * continuam deduplicados.
 *
 * Sempre responde 200 quando o request é autêntico (evita retry de até 24h da GGPix).
 */
export async function handleGgpixWebhook(rawBody: string): Promise<Response> {
  const ev = parseGgpixEvent(rawBody);
  console.log('[ggpix-webhook]', {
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
        {
          const { notificarPrimeiraVenda } = await import('@/lib/analytics/server');
          await notificarPrimeiraVenda(r.primeiraVenda);
        }
        // saque automático: varre o saldo se a regra do usuário estiver ativa (best-effort).
        if (r.creditedUserId) {
          const { getPix } = await import('@/lib/payments/instance');
          const pix = await getPix();
          const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
          await maybeAutoWithdraw(db, pix, r.creditedUserId);
        }
        // retoma fluxo do bot parado em wait_payment, se a cobrança veio de um fluxo.
        try {
          const { resumeAfterPayment } = await import('@/services/flow/resume-payment');
          await resumeAfterPayment(db, ev.externalId);
        } catch (e) {
          console.error('[ggpix-webhook] resumeAfterPayment falhou', e);
        }
        // entrega da venda do funil, se a cobrança veio de um funil. Nunca quebra o ack.
        try {
          const { fulfillPaidSale } = await import('@/services/funnels/funnel-fulfillment.service');
          await fulfillPaidSale(db, ev.externalId);
        } catch (e) {
          console.error('[ggpix-webhook] fulfillPaidSale falhou', e);
        }
        // entrega de link de pagamento com digital delivery. Nunca quebra o ack.
        try {
          const { sendDeliveryIfEnabled } = await import('@/services/payment-link');
          await sendDeliveryIfEnabled(db, ev.externalId);
        } catch (e) {
          console.error('[ggpix-webhook] sendDeliveryIfEnabled falhou', e);
        }
        // mensagem de agradecimento do lembrete de cobrança, se configurada. Nunca quebra o ack.
        try {
          const { notifyCobrancaPaid } = await import('@/services/cobranca');
          await notifyCobrancaPaid(db, ev.externalId);
        } catch (e) {
          console.error('[ggpix-webhook] notifyCobrancaPaid falhou', e);
        }
      } else if (ev.status === 'paid' || ev.status === 'failed' || ev.status === 'canceled') {
        // PIX_OUT terminal — pending não altera estado.
        await processTransferEvent(db, {
          providerEventId,
          transacaoId: ev.externalId,
          status: ev.status === 'paid' ? 'success' : 'failed',
          providerRef: ev.providerRef || undefined,
        });
      }
    } catch (err) {
      // transação/cobrança desconhecida (webhook de teste/retry) — ack mesmo assim.
      if (!(err instanceof NotFoundError)) throw err;
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
