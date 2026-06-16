import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { db } from "@/db/client";
import { processCobrancaWebhook } from "@/services/cobranca";
import { verifyWebhookSignature } from "@/lib/bspay/sign";
import { NotFoundError } from "@/lib/errors";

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

        let payload: unknown = null;
        try {
          payload = rawBody === "" ? null : JSON.parse(rawBody);
        } catch {
          payload = null;
        }
        const body = (payload as { requestBody?: unknown } | null)?.requestBody;

        if (!body || typeof body !== "object") {
          return new Response(JSON.stringify({ error: "json inválido" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const b = body as Record<string, unknown>;
        if (b.transactionType === "RECEIVEPIX") {
          try {
            await processCobrancaWebhook(db, {
              providerEventId: String(b.transactionId),
              externalId: String(b.external_id),
              status: String(b.status),
              contraparte: (b.creditParty as { name?: string } | undefined)?.name,
            });
          } catch (err) {
            // cobrança desconhecida (ex: webhook de teste/retry da bspay) — ack mesmo assim
            // para evitar reenvios infinitos do provedor.
            if (!(err instanceof NotFoundError)) throw err;
          }
        }

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
