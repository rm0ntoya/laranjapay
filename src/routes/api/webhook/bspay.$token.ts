import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { handleBspayWebhook } from "@/lib/bspay/webhook";

/**
 * Webhook da BSPay com token no PATH (mecanismo comprovado do design original
 * `/api/webhooks/bspay/[token]`). A app embute esse token na `postback_url`
 * enviada à BSPay, que chama a URL exata de volta — autêntico sem depender do
 * webhook_secret (HMAC) que a BSPay ainda não forneceu.
 */
export const Route = createFileRoute("/api/webhook/bspay/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const expected = process.env.BSPAY_WEBHOOK_TOKEN;
        if (!expected || params.token !== expected) {
          return new Response(JSON.stringify({ error: "unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        const rawBody = await request.text();
        return handleBspayWebhook(rawBody);
      },
    },
  },
});
