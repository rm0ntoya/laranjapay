import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { handleAsaasCriticalAction } from "@/lib/payments/asaas/critical-action-handler";

/** Compara strings em tempo constante (evita timing attack no token). */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * "Mecanismo de validação de saque via webhooks" da Asaas — distinto do webhook de
 * pagamentos (asaas.$token). Cadastrar em Menu Asaas > Integrações > Mecanismos de
 * segurança: URL = https://<domínio>/api/webhook/asaas-critical/<ASAAS_WEBHOOK_TOKEN_CRITICAL>,
 * token de autenticação = mesmo valor de ASAAS_WEBHOOK_TOKEN_CRITICAL.
 * Mesma dupla defesa do webhook de pagamentos (token no path + header `asaas-access-token`),
 * mas aqui a resposta PRECISA conter {"status":"APPROVED"|"REFUSED"} — não é um ack fire-and-forget.
 */
export const Route = createFileRoute("/api/webhook/asaas-critical/$token")({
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

        const [expectedProd, expectedSandbox] = await Promise.all([
          getCredential(db, "asaas", "WEBHOOK_TOKEN_CRITICAL"),
          getCredential(db, "asaas", "WEBHOOK_TOKEN_CRITICAL_SANDBOX"),
        ]);
        const expected = [expectedProd, expectedSandbox].find((t) => t && safeEqual(params.token, t));
        if (!expected) return unauthorized("unauthorized");

        const headerToken = request.headers.get("asaas-access-token") ?? "";
        if (!safeEqual(headerToken, expected)) return unauthorized("invalid token header");

        const rawBody = await request.text();
        return handleAsaasCriticalAction(rawBody, db);
      },
    },
  },
});
