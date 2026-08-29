import { db } from '@/db/client';
import { processCobrancaWebhook } from '@/services/cobranca';
import { processTransferEvent } from '@/services/webhook';
import { NotFoundError, DomainError } from '@/lib/errors';

/** Eventos que indicam cobrança liquidada (confirmado contra docs.asaas.com/docs/payment-events).
 *  Pagamento em dinheiro NÃO tem evento próprio — dispara PAYMENT_RECEIVED normal, só com
 *  billingType/status "RECEIVED_IN_CASH" dentro do objeto payment (já tratado em mapStatus). */
const PAID_EVENTS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED']);
const TRANSFER_DONE = new Set(['TRANSFER_DONE']);
const TRANSFER_FAILED = new Set(['TRANSFER_FAILED', 'TRANSFER_CANCELLED']);

const OK = () =>
  new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** true se o erro representa "registro referenciado não existe" — cobrança ou transação
 *  desconhecida (webhook de teste/retry da Asaas). Esses NUNCA devem virar 5xx: a Asaas
 *  pausa a fila de entrega após respostas repetidas fora de 200.
 *
 *  NOTA: processCobrancaWebhook lança NotFoundError, mas processTransferEvent lança um
 *  DomainError('transação não encontrada', 'TRANSACAO_NOT_FOUND') "cru" (não é instanceof
 *  NotFoundError — NotFoundError é uma subclasse de DomainError, não o contrário). Checar só
 *  `instanceof NotFoundError` deixaria esse caso escapar como exceção não tratada. */
function isNotFoundLikeError(err: unknown): boolean {
  if (err instanceof NotFoundError) return true;
  if (err instanceof DomainError && err.code === 'TRANSACAO_NOT_FOUND') return true;
  return false;
}

/**
 * Processa webhook Asaas (já autenticado na rota). Sempre 200 quando o request é
 * autêntico — a Asaas PAUSA a fila de webhooks após erros repetidos, então evento
 * desconhecido/cobrança/transação inexistente é ack + log, nunca 4xx/5xx.
 *
 * Dedupe: providerEventId = id do evento (evt_...), com fallback sintético
 * `${id do payment/transfer}:${event}` para o caso raro de a Asaas não mandar `id`.
 * PK de webhook_eventos.provider_event_id já descarta retries. PAYMENT_RECEIVED e
 * PAYMENT_CONFIRMED têm evt ids diferentes, mas processCobrancaWebhook é idempotente
 * por cobrança já paga (mesmo pipeline do ggpix) — não credita duas vezes.
 */
export async function handleAsaasWebhook(rawBody: string): Promise<Response> {
  let ev: Record<string, unknown>;
  try {
    ev = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    console.error('[asaas-webhook] corpo não-JSON', { preview: rawBody.slice(0, 120) });
    return OK();
  }

  const event = String(ev.event ?? '');
  const eventId = String(ev.id ?? '');
  const payment = (ev.payment ?? null) as Record<string, unknown> | null;
  const transfer = (ev.transfer ?? null) as Record<string, unknown> | null;
  console.log('[asaas-webhook]', { event, eventId, paymentId: payment?.id, transferId: transfer?.id });

  try {
    const externalRef = String(payment?.externalReference ?? '');

    if (externalRef.startsWith('card:')) {
      const cardCobrancaId = externalRef.slice('card:'.length);
      const providerEventId = eventId || `${String(payment?.id)}:${event}`;
      const map: Record<string, 'CONFIRMED' | 'RECEIVED' | 'REFUNDED' | 'CHARGEBACK'> = {
        PAYMENT_CONFIRMED: 'CONFIRMED',
        PAYMENT_RECEIVED: 'RECEIVED',
        PAYMENT_REFUNDED: 'REFUNDED',
        PAYMENT_CHARGEBACK_REQUESTED: 'CHARGEBACK',
      };
      const mapped = map[event];
      if (mapped) {
        try {
          const { processCardWebhook } = await import('@/services/card-checkout');
          const r = await processCardWebhook(db, { providerEventId, cardCobrancaId, event: mapped });
          // Avisos ao vendedor, fora da transação e best-effort. Até 2026-08-05 o cartão não
          // avisava nada: quem vendia só descobria abrindo a tela de vendas.
          if (r.vendaAprovadaId) {
            const { avisarVendaCartaoAprovada } = await import('@/services/card-checkout');
            await avisarVendaCartaoAprovada(db, r.vendaAprovadaId);
          }
          if (r.aviso) {
            const { notificarEPush } = await import('@/services/notificacoes');
            await notificarEPush(db, r.aviso.userId, r.aviso);
          }
        } catch (err) {
          if (!isNotFoundLikeError(err)) throw err;
          console.error('[asaas-webhook/card] cobrança de cartão não encontrada (ack mesmo assim)', err);
        }
        // entrega digital na CONFIRMAÇÃO (comprador pagou; não espera a liquidação D+32).
        if (mapped === 'CONFIRMED') {
          try {
            const { sendCardDeliveryIfEnabled } = await import('@/services/card-checkout');
            await sendCardDeliveryIfEnabled(db, cardCobrancaId);
          } catch (e) {
            console.error('[asaas-webhook/card] delivery falhou', e);
          }
        }
      }
      // demais eventos card:* sem mapeamento (ex.: PAYMENT_UPDATED): ack silencioso.
      return OK();
    }

    if (externalRef.startsWith('boleto:')) {
      const boletoId = externalRef.slice('boleto:'.length);
      const providerEventId = eventId || `${String(payment?.id)}:${event}`;
      try {
        const { processBoletoWebhook } = await import('@/services/boleto');
        const r = await processBoletoWebhook(db, {
          providerEventId,
          externalId: boletoId,
          event,
          contraparte: undefined,
        });
        if (r.creditedUserId) {
          try {
            const { getPix } = await import('@/lib/payments/instance');
            const pix = await getPix();
            const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
            await maybeAutoWithdraw(db, pix, r.creditedUserId);
          } catch (e) {
            console.error('[asaas-webhook/boleto] maybeAutoWithdraw falhou', e);
          }
          try {
            const { fulfillBoletoDelivery } = await import('@/services/boleto');
            await fulfillBoletoDelivery(db, boletoId);
          } catch (e) {
            console.error('[asaas-webhook/boleto] fulfillBoletoDelivery falhou', e);
          }
          try {
            const { notifyBoletoPaid } = await import('@/services/boleto');
            await notifyBoletoPaid(db, boletoId);
          } catch (e) {
            console.error('[asaas-webhook/boleto] notifyBoletoPaid falhou', e);
          }
        }
      } catch (err) {
        if (!isNotFoundLikeError(err)) throw err;
        console.error('[asaas-webhook/boleto] boleto não encontrado (ack mesmo assim)', err);
      }
      return OK();
    }

    if (PAID_EVENTS.has(event) && payment?.externalReference) {
      const externalId = String(payment.externalReference);
      const providerEventId = eventId || `${String(payment.id)}:${event}`;
      const r = await processCobrancaWebhook(db, {
        providerEventId,
        externalId,
        status: 'PAID',
      });
      {
        const { notificarPrimeiraVenda } = await import('@/lib/analytics/server');
        await notificarPrimeiraVenda(r.primeiraVenda);
      }
      // Paridade com o webhook do ggpix: saque automático + retomadas best-effort.
      if (r.creditedUserId) {
        try {
          const { getPix } = await import('@/lib/payments/instance');
          const pix = await getPix();
          const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
          await maybeAutoWithdraw(db, pix, r.creditedUserId);
        } catch (e) {
          console.error('[asaas-webhook] maybeAutoWithdraw falhou', e);
        }
        // retoma fluxo do bot parado em wait_payment, se a cobrança veio de um fluxo.
        try {
          const { resumeAfterPayment } = await import('@/services/flow/resume-payment');
          await resumeAfterPayment(db, externalId);
        } catch (e) {
          console.error('[asaas-webhook] resumeAfterPayment falhou', e);
        }
        // entrega da venda do funil, se a cobrança veio de um funil. Nunca quebra o ack.
        try {
          const { fulfillPaidSale } = await import('@/services/funnels/funnel-fulfillment.service');
          await fulfillPaidSale(db, externalId);
        } catch (e) {
          console.error('[asaas-webhook] fulfillPaidSale falhou', e);
        }
        // entrega de link de pagamento com digital delivery. Nunca quebra o ack.
        try {
          const { sendDeliveryIfEnabled } = await import('@/services/payment-link');
          await sendDeliveryIfEnabled(db, externalId);
        } catch (e) {
          console.error('[asaas-webhook] sendDeliveryIfEnabled falhou', e);
        }
        // mensagem de agradecimento do lembrete de cobrança, se configurada. Nunca quebra o ack.
        try {
          const { notifyCobrancaPaid } = await import('@/services/cobranca');
          await notifyCobrancaPaid(db, externalId);
        } catch (e) {
          console.error('[asaas-webhook] notifyCobrancaPaid falhou', e);
        }
      }
    } else if ((TRANSFER_DONE.has(event) || TRANSFER_FAILED.has(event)) && transfer?.externalReference) {
      await processTransferEvent(db, {
        providerEventId: eventId || `${String(transfer.id)}:${event}`,
        transacaoId: String(transfer.externalReference),
        status: TRANSFER_DONE.has(event) ? 'success' : 'failed',
        providerRef: transfer.id ? String(transfer.id) : undefined,
      });
    } else if (PAID_EVENTS.has(event) && payment && !payment.externalReference && payment.billingType === 'PIX') {
      // Pix recebido diretamente numa EVP do pool (sem externalReference — cobrança,
      // boleto e link de pagamento SEMPRE têm externalReference; só o Payment que a
      // Asaas cria automaticamente pra um Pix direto-na-chave chega sem ela).
      const pixTransactionId = payment.pixTransaction ? String(payment.pixTransaction) : null;
      if (pixTransactionId) {
        const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
        const { processTemporaryPixKeyPayment } = await import('@/services/temporary-pix-key-credit');
        const asaasAddressKeys = await getAsaasAddressKeys();
        const providerEventId = eventId || `${String(payment.id)}:${event}`;
        const r = await processTemporaryPixKeyPayment(db, asaasAddressKeys, {
          providerEventId, paymentId: String(payment.id), pixTransactionId,
        });
        if (r.creditedUserId) {
          try {
            const { getPix } = await import('@/lib/payments/instance');
            const pix = await getPix();
            const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
            await maybeAutoWithdraw(db, pix, r.creditedUserId);
          } catch (e) {
            console.error('[asaas-webhook/temp-pix-key] maybeAutoWithdraw falhou', e);
          }
          // Notificação in-app + push com o nome do pagador (spec 2026-07-11) — mesmo
          // padrão fire-and-forget de cobranca.ts: nunca quebra o ack do webhook.
          try {
            const { formatBRL } = await import('@/domain/money');
            const { criarNotificacao } = await import('@/services/notificacoes');
            const titulo = 'PIX recebido';
            const valor = formatBRL(r.netAmountCents ?? 0);
            const mensagem = r.payerName ? `Você recebeu ${valor} de ${r.payerName}` : `Você recebeu ${valor}`;
            await criarNotificacao(db, r.creditedUserId, { tipo: 'pix_recebido', titulo, mensagem });
            const { sendPushToUser } = await import('@/services/push');
            await sendPushToUser(db, r.creditedUserId, titulo, mensagem);
            const { sendWebPushToUser } = await import('@/services/web-push');
            await sendWebPushToUser(db, r.creditedUserId, titulo, mensagem);
          } catch (e) {
            console.error('[asaas-webhook/temp-pix-key] notificação falhou (crédito ok)', e);
          }
        }
      } else {
        console.error('[asaas-webhook/temp-pix-key] PAYMENT_RECEIVED sem externalReference nem pixTransaction — evento inesperado', { paymentId: payment.id });
      }
    }
    // demais eventos: ack silencioso (já logado acima)
  } catch (err) {
    // cobrança/transação desconhecida (teste/retry) — ack mesmo assim.
    if (!isNotFoundLikeError(err)) throw err;
    console.error('[asaas-webhook] registro referenciado não encontrado (ack mesmo assim)', err);
  }

  return OK();
}
