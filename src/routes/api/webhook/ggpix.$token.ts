import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { validateHmac } from "@/lib/payments/ggpix/webhook";
import { handleGgpixWebhook } from "@/lib/payments/ggpix/webhook-handler";

/** Compara strings em tempo constante (evita timing attack no Bearer token). */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da GGPixAPI.
 *
 * Tripla defesa:
 *  1) Token no PATH (GGPIXAPI_WEBHOOK_TOKEN) — a webhookUrl enviada à GGPix embute
 *     esse token; só quem o conhece chega aqui.
 *  2) Bearer token (GGPIXAPI_WEBHOOK_BEARER_TOKEN) — header `Authorization: Bearer ...`
 *     configurado no painel GGPix. Validado se a env estiver setada.
 *  3) HMAC-SHA256 (GGPIXAPI_WEBHOOK_HMAC_SECRET) sobre o corpo bruto, header
 *     `X-Webhook-Signature: t=,v1=`, com janela anti-replay de 300s. Validado se setado.
 *
 * GGPix pode enviar Bearer, HMAC, ou ambos (config do painel). Exigimos cada um
 * cuja env correspondente esteja definida. Falha em qualquer um -> 401.
 * Autêntico -> 200 (mesmo sem cobrança/transação correspondente), para não
 * disparar os retries de 24h da GGPix.
 */
export const Route = createFileRoute("/api/webhook/ggpix/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const unauthorized = (error: string) =>
          new Response(JSON.stringify({ error }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });

        const expectedToken = process.env.GGPIXAPI_WEBHOOK_TOKEN;
        if (!expectedToken || params.token !== expectedToken) {
          return unauthorized("unauthorized");
        }

        // Bearer token (se configurado no painel + env).
        const bearer = process.env.GGPIXAPI_WEBHOOK_BEARER_TOKEN;
        if (bearer) {
          const auth = request.headers.get("authorization") ?? "";
          if (!safeEqual(auth, `Bearer ${bearer}`)) return unauthorized("invalid bearer");
        }

        const rawBody = await request.text();

        // HMAC (se configurado no painel + env).
        const secret = process.env.GGPIXAPI_WEBHOOK_HMAC_SECRET;
        if (secret && !validateHmac(rawBody, request.headers.get("x-webhook-signature"), secret)) {
          return unauthorized("invalid signature");
        }

        // exige pelo menos um mecanismo de autenticidade além do path token.
        if (!bearer && !secret) return unauthorized("auth not configured");

        return handleGgpixWebhook(rawBody);
      },
    },
  },
});
