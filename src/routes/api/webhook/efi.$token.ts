import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { handleEfiWebhook } from "@/lib/payments/efi/webhook-handler";

/** Compara strings em tempo constante (evita timing attack no token). */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da Efí (chave Pix temporária — sistema paralelo ao da Asaas).
 *
 * Defesa: token no PATH (efi.WEBHOOK_TOKEN / _SANDBOX) — embutido na URL registrada por
 * chave (PUT /v2/webhook/:chave). Aceita o token de PRODUÇÃO ou de SANDBOX independente do
 * toggle efiSandboxEnabled (mesma lógica do webhook Asaas: o toggle controla pra onde SAÍMOS,
 * não qual ambiente pode nos entregar). A Efí exige mTLS na entrega, mas a validação de
 * token no path é a defesa aplicável no edge da app. Autêntico -> sempre 200.
 */
export const Route = createFileRoute("/api/webhook/efi/$token")({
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
          getCredential(db, "efi", "WEBHOOK_TOKEN"),
          getCredential(db, "efi", "WEBHOOK_TOKEN_SANDBOX"),
        ]);
        const expected = [expectedProd, expectedSandbox].find((t) => t && safeEqual(params.token, t));
        if (!expected) return unauthorized("unauthorized");

        const rawBody = await request.text();
        return handleEfiWebhook(rawBody);
      },
    },
  },
});
