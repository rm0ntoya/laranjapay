import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { handleAsaasWebhook } from "@/lib/payments/asaas/webhook-handler";

/** Compara strings em tempo constante (evita timing attack no token). */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da Asaas. Dupla defesa (spec §8):
 *  1) Token no PATH (ASAAS_WEBHOOK_TOKEN) — embutido na URL cadastrada no painel Asaas.
 *  2) Header `asaas-access-token` — valor configurado no painel Asaas ("Token de autenticação"),
 *     deve bater com o mesmo ASAAS_WEBHOOK_TOKEN.
 * Autêntico → sempre 200 (Asaas pausa a fila de webhooks após erros repetidos).
 */
export const Route = createFileRoute("/api/webhook/asaas/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const unauthorized = (error: string) =>
          new Response(JSON.stringify({ error }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
          });

        const { getDb } = await import("@/lib/server/db.server");
        const { getCredential } = await import("@/services/provider-credentials");
        const db = getDb();

        const expected = await getCredential(db, "asaas", "WEBHOOK_TOKEN");
        if (!expected || !safeEqual(params.token, expected)) return unauthorized("unauthorized");

        const headerToken = request.headers.get("asaas-access-token") ?? "";
        if (!safeEqual(headerToken, expected)) return unauthorized("invalid token header");

        const rawBody = await request.text();
        return handleAsaasWebhook(rawBody);
      },
    },
  },
});
