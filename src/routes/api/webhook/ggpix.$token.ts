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
 * Tripla defesa (agora lida via provider_credentials, com fallback env var — ver
 * src/services/provider-credentials.ts):
 *  1) Token no PATH (ggpix.WEBHOOK_TOKEN).
 *  2) Bearer token (ggpix.WEBHOOK_BEARER_TOKEN) — header `Authorization: Bearer ...`.
 *  3) HMAC-SHA256 (ggpix.WEBHOOK_HMAC_SECRET) sobre o corpo bruto, header
 *     `X-Webhook-Signature: t=,v1=`, janela anti-replay de 300s.
 *
 * Falha em qualquer um -> 401. Autêntico -> 200 (evita retries de 24h da GGPix).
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

        const { getDb } = await import("@/lib/server/db.server");
        const { getCredential } = await import("@/services/provider-credentials");
        const db = getDb();

        const expectedToken = await getCredential(db, "ggpix", "WEBHOOK_TOKEN");
        if (!expectedToken || params.token !== expectedToken) {
          return unauthorized("unauthorized");
        }

        const bearer = await getCredential(db, "ggpix", "WEBHOOK_BEARER_TOKEN");
        if (bearer) {
          const auth = request.headers.get("authorization") ?? "";
          if (!safeEqual(auth, `Bearer ${bearer}`)) return unauthorized("invalid bearer");
        }

        const rawBody = await request.text();

        const secret = await getCredential(db, "ggpix", "WEBHOOK_HMAC_SECRET");
        if (secret && !validateHmac(rawBody, request.headers.get("x-webhook-signature"), secret)) {
          return unauthorized("invalid signature");
        }

        if (!bearer && !secret) return unauthorized("auth not configured");

        return handleGgpixWebhook(rawBody);
      },
    },
  },
});
