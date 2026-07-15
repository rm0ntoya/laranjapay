import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { db } from "@/db/client";
import { verifyWebhookSignature } from "@/lib/didit/client";
import { processKycWebhook } from "@/services/kyc";

/** Guarda só um resumo do decision (sem documento/PII sensível). */
function summarizeDecision(decision: unknown) {
  if (!decision || typeof decision !== "object") return null;
  const d = decision as Record<string, unknown>;
  return {
    idVerified: Array.isArray(d.id_verifications) ? d.id_verifications.length > 0 : undefined,
    amlFlags: Array.isArray(d.aml_screenings) ? d.aml_screenings.length : undefined,
  };
}

export const Route = createFileRoute("/api/webhook/didit")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text(); // corpo BRUTO — não usar request.json() antes de verificar
        const signature = request.headers.get("x-signature") ?? "";
        const timestamp = Number(request.headers.get("x-timestamp") ?? "0");

        const { getCredential } = await import("@/services/provider-credentials");
        const secret = await getCredential(db, "didit", "WEBHOOK_SECRET");

        const valid = !!secret && verifyWebhookSignature({
          rawBody, signature, timestamp, secret,
        });
        if (!valid) {
          return new Response(JSON.stringify({ error: "assinatura inválida" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return new Response(JSON.stringify({ error: "json inválido" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        // só tratamos eventos de sessão KYC
        if (payload?.webhook_type === "status.updated" && payload?.session_kind !== "business") {
          await processKycWebhook(db, {
            eventId: String(payload.event_id),
            vendorData: String(payload.vendor_data),
            status: String(payload.status),
            sessionId: String(payload.session_id),
            decision: summarizeDecision(payload.decision),
          });
        }

        // 200 sempre que autêntico (evita retries desnecessários)
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
