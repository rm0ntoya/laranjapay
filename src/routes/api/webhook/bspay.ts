import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { verifyWebhookSignature } from "@/lib/bspay/sign";
import { handleBspayWebhook } from "@/lib/bspay/webhook";

/**
 * Valida a autenticidade do webhook da BSPay.
 *
 * - Se BSPAY_WEBHOOK_SECRET estiver configurado, valida a assinatura HMAC
 *   enviada no header `X-Webhook-Signature` sobre o corpo bruto da requisição.
 * - Caso contrário, valida o token estático enviado no header `X-Webhook-Token`
 *   contra BSPAY_WEBHOOK_TOKEN (substitui o antigo token na URL `[token]`).
 */
function isAuthentic(rawBody: string, request: Request): boolean {
  // 1) HMAC (preferido, quando o webhook_secret da BSPay estiver configurado).
  const secret = process.env.BSPAY_WEBHOOK_SECRET;
  if (secret) {
    const signature = request.headers.get("x-webhook-signature");
    if (verifyWebhookSignature(rawBody, signature, secret)) return true;
  }

  // 2) Token compartilhado: a app embute ?token=... na postback_url enviada à BSPay,
  //    que ecoa a URL exata. Validamos o token da query (ou header, compat).
  const expectedToken = process.env.BSPAY_WEBHOOK_TOKEN;
  if (expectedToken) {
    const queryToken = new URL(request.url).searchParams.get("token");
    const headerToken = request.headers.get("x-webhook-token");
    if (queryToken === expectedToken || headerToken === expectedToken) return true;
  }

  return false;
}

export const Route = createFileRoute("/api/webhook/bspay")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();

        if (!isAuthentic(rawBody, request)) {
          return new Response(JSON.stringify({ error: "unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        // Parsing tolerante + processamento compartilhado com a rota de token-no-path.
        return handleBspayWebhook(rawBody);
      },
    },
  },
});
