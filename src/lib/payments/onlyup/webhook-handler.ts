import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { cobrancas } from '@/db/schema/cobrancas';
import { transacoes } from '@/db/schema/transacoes';
import { processCobrancaWebhook } from '@/services/cobranca';
import { processTransferEvent } from '@/services/webhook';
import { NotFoundError } from '@/lib/errors';
import { parseOnlyUpEvent } from './webhook';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleOnlyUpWebhook(rawBody: string): Promise<Response> {
  const ev = parseOnlyUpEvent(rawBody);
  console.log('[onlyup-webhook]', {
    parsed: !!ev,
    externalId: ev?.externalId,
    providerRef: ev?.providerRef,
    type: ev?.type,
    status: ev?.status,
    needsLookup: ev?.needsProviderRefLookup,
  });

  if (ev && ev.externalId) {
    const providerEventId = `${ev.providerRef || ev.externalId}:${ev.status}`;
    try {
      if (ev.type === 'PIX_IN') {
        let resolvedExternalId = ev.externalId;

        // New webhook format: externalId is 'in:txId', not a UUID — resolve via DB
        if (ev.needsProviderRefLookup || !UUID_RE.test(resolvedExternalId)) {
          const [cob] = await db
            .select({ id: cobrancas.id })
            .from(cobrancas)
            .where(eq(cobrancas.providerRef, ev.providerRef));
          if (!cob) {
            console.warn('[onlyup-webhook] cobrança não encontrada para providerRef', ev.providerRef);
            return new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          resolvedExternalId = cob.id;
        }

        const r = await processCobrancaWebhook(db, {
          providerEventId,
          externalId: resolvedExternalId,
          status: ev.status === 'paid' ? 'PAID' : ev.status,
          contraparte: ev.counterparty?.name ?? undefined,
        });

        // Fora da transação: Measurement Protocol é I/O externo. Se falhar, o
        // pagamento já está creditado — analytics não derruba dinheiro.
        {
          const { notificarPrimeiraVenda } = await import('@/lib/analytics/server');
          await notificarPrimeiraVenda(r.primeiraVenda);
        }

        if (r.creditedUserId) {
          const { getPix } = await import('@/lib/payments/instance');
          const pix = await getPix();
          const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
          await maybeAutoWithdraw(db, pix, r.creditedUserId);
        }

        try {
          const { resumeAfterPayment } = await import('@/services/flow/resume-payment');
          await resumeAfterPayment(db, resolvedExternalId);
        } catch (e) {
          console.error('[onlyup-webhook] resumeAfterPayment falhou', e);
        }

        try {
          const { fulfillPaidSale } = await import('@/services/funnels/funnel-fulfillment.service');
          await fulfillPaidSale(db, resolvedExternalId);
        } catch (e) {
          console.error('[onlyup-webhook] fulfillPaidSale falhou', e);
        }

        try {
          const { sendDeliveryIfEnabled } = await import('@/services/payment-link');
          await sendDeliveryIfEnabled(db, resolvedExternalId);
        } catch (e) {
          console.error('[onlyup-webhook] sendDeliveryIfEnabled falhou', e);
        }

        try {
          const { notifyCobrancaPaid } = await import('@/services/cobranca');
          await notifyCobrancaPaid(db, resolvedExternalId);
        } catch (e) {
          console.error('[onlyup-webhook] notifyCobrancaPaid falhou', e);
        }
      } else if (ev.status === 'paid' || ev.status === 'failed' || ev.status === 'canceled') {
        let resolvedTransacaoId = ev.externalId;

        // A OnlyUp às vezes ecoa o próprio ID dela em vez do nosso x-idempotency-key
        // (mesmo problema já visto no PIX_IN) — se externalId não é um UUID nosso,
        // tenta achar a transação pelo providerRef gravado no cashOut (ver real.ts).
        if (!UUID_RE.test(resolvedTransacaoId)) {
          const [tx] = await db
            .select({ id: transacoes.id })
            .from(transacoes)
            .where(eq(transacoes.providerRef, ev.providerRef));
          if (!tx) {
            console.warn('[onlyup-webhook] cash-out não encontrado para providerRef', ev.providerRef);
            return new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          resolvedTransacaoId = tx.id;
        }

        await processTransferEvent(db, {
          providerEventId,
          transacaoId: resolvedTransacaoId,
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
