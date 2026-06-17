import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

export const Route = createFileRoute('/api/cron/deliver-webhooks')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const cronSecret = process.env.CRON_SECRET;
        if (cronSecret) {
          const auth = request.headers.get('authorization');
          if (auth !== `Bearer ${cronSecret}`) {
            return new Response('unauthorized', { status: 401 });
          }
        }

        const { getDb } = await import('@/lib/server/db.server');
        const { deliverPendingWebhooks } = await import('@/services/webhook-delivery');
        await deliverPendingWebhooks(getDb());
        return new Response('ok', { status: 200 });
      },
    },
  },
});
