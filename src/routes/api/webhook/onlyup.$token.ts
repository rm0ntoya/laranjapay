import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { validateOnlyUpHeader } from "@/lib/payments/onlyup/webhook";
import { handleOnlyUpWebhook } from "@/lib/payments/onlyup/webhook-handler";

/** Compara strings em tempo constante (evita timing attack no path token). */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da OnlyUp.
 *
 * Dupla defesa (lida via provider_credentials, com fallback env var — ver
 * src/services/provider-credentials.ts):
 *  1) Token no PATH (onlyup.WEBHOOK_TOKEN) — embutido na webhookUrl configurada.
 *  2) Header customizado (onlyup.WEBHOOK_HEADER_NAME + onlyup.WEBHOOK_HEADER_VALUE)
 *     — configurado no painel OnlyUp. Validado se ambos estiverem preenchidos.
 *
 * Autentica e responde 200 para evitar retries da OnlyUp.
 */
export const Route = createFileRoute("/api/webhook/onlyup/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const unauthorized = (error: string) =>
          new Response(JSON.stringify({ error }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });

        const { getDb } = await import("@/lib/server/db.server");
        const { getCredential } = await import("@/services/provider-credentials");
        const db = getDb();

        const expectedToken = await getCredential(db, "onlyup", "WEBHOOK_TOKEN");
        if (!expectedToken || !safeEqual(params.token, expectedToken)) {
          return unauthorized("unauthorized");
        }

        const headerName = await getCredential(db, "onlyup", "WEBHOOK_HEADER_NAME");
        const headerValue = await getCredential(db, "onlyup", "WEBHOOK_HEADER_VALUE");
        if (headerName && headerValue) {
          const allHeaders: Record<string, string> = {};
          request.headers.forEach((v, k) => { allHeaders[k] = v; });
          if (!validateOnlyUpHeader(allHeaders, headerName, headerValue)) {
            return unauthorized("invalid header");
          }
        }

        const rawBody = await request.text();
        return handleOnlyUpWebhook(rawBody);
      },
    },
  },
});
