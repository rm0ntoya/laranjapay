import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";

async function verifyQStashSignature(request: Request): Promise<boolean> {
  const currentKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!currentKey && !nextKey) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return true;
    const auth = request.headers.get("authorization") ?? "";
    const expected = `Bearer ${cronSecret}`;
    return auth.length === expected.length && timingSafeEqual(Buffer.from(auth), Buffer.from(expected));
  }
  const signature = request.headers.get("upstash-signature");
  if (!signature) return false;
  const body = await request.text();
  for (const key of [currentKey, nextKey].filter(Boolean) as string[]) {
    try {
      const [header, payload, sig] = signature.split(".");
      const data = `${header}.${payload}`;
      const cryptoKey = await crypto.subtle.importKey(
        "raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
      );
      const sigBytes = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      if (await crypto.subtle.verify("HMAC", cryptoKey, sigBytes, new TextEncoder().encode(data))) return true;
    } catch { /* tenta a próxima chave */ }
  }
  return false;
}

export const Route = createFileRoute("/api/cron/temp-pix-key-maintenance")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });

        const { db } = await import("@/db/client");
        const { getAsaasAddressKeys } = await import("@/lib/payments/instance");
        const { isTempPixKeyEnabled } = await import("@/services/platform-settings");
        const { isTempPixKeyEnvEnabled, TEMP_PIX_KEY_CONFIG } = await import("@/config/temporary-pix-key");

        if (!isTempPixKeyEnvEnabled() || !(await isTempPixKeyEnabled(db))) {
          return new Response(JSON.stringify({ ok: true, skipped: "disabled" }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        }

        const asaas = await getAsaasAddressKeys();
        try {
          const { replenishPool, pollActivatingKeys } = await import("@/services/temporary-pix-key-pool");
          const { expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys } = await import("@/services/temporary-pix-key-expiration");

          const replenish = await replenishPool(db, asaas, TEMP_PIX_KEY_CONFIG);
          const activation = await pollActivatingKeys(db, asaas, TEMP_PIX_KEY_CONFIG);
          const expiration = await expireDueSessions(db);
          const deletionRequests = await requestDeletionForExpiringKeys(db, asaas);
          const deletion = await pollDeletingKeys(db, asaas, TEMP_PIX_KEY_CONFIG);

          const { repairPendingCredits } = await import("@/services/temporary-pix-key-reconciliation");
          const reconciliation = await repairPendingCredits(db);

          return new Response(JSON.stringify({ ok: true, replenish, activation, expiration, deletionRequests, deletion, reconciliation }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        } catch (e) {
          console.error("[cron/temp-pix-key-maintenance] falhou:", e);
          return new Response(JSON.stringify({ ok: false, error: String(e) }), {
            status: 500, headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
