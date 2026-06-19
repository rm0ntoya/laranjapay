import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

export const Route = createFileRoute('/api/webhook/bspay-crypto/$token')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const expected = process.env.BSPAY_CRYPTO_WEBHOOK_TOKEN;
        if (!expected || params.token !== expected) {
          return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
        }
        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return new Response('bad request', { status: 400 }); }

        const { db } = await import('@/db/client');
        const { processCryptoWebhook } = await import('@/services/crypto-webhook');
        const data = (body.data ?? body) as Record<string, any>;
        try {
          await processCryptoWebhook(db, {
            event: String(body.event ?? data.event) as any,
            providerEventId: String(body.event_id ?? data.event_id ?? data.transaction_id),
            transaction_id: String(data.transaction_id ?? ''),
            external_id: data.external_id ? String(data.external_id) : undefined,
            address: data.address ? String(data.address) : undefined,
            asset: String(data.currency ?? data.asset ?? ''),
            network: String(data.chain ?? data.network ?? ''),
            amount: String(data.amount ?? '0'),
            confirmations: Number(data.confirmations ?? 0),
            tx_hash: data.tx_hash ? String(data.tx_hash) : undefined,
          });
        } catch (err) {
          console.error('[bspay-crypto webhook] erro', String(err));
        }
        return new Response('ok', { status: 200 });
      },
    },
  },
});
