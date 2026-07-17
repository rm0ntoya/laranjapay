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

/** Espelha /api/cron/temp-pix-key-maintenance (Asaas), sistema Efí paralelo — mesma
 *  ordem de chamadas do pipeline. Sem reconciliação equivalente (repairPendingCredits):
 *  nenhum efi-pix-key-reconciliation.ts foi construído nesta task (fora do escopo do
 *  brief Task C, que só pede o passo "se equivalente existir" — não existe ainda). */
export const Route = createFileRoute("/api/cron/efi-pix-key-maintenance")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });

        const { db } = await import("@/db/client");
        const { getEfiAddressKeys } = await import("@/lib/payments/instance");
        const { isEfiPixKeyEnabled } = await import("@/services/platform-settings");
        const { isEfiPixKeyEnvEnabled, EFI_PIX_KEY_CONFIG } = await import("@/config/efi-pix-key");

        if (!isEfiPixKeyEnvEnabled() || !(await isEfiPixKeyEnabled(db))) {
          return new Response(JSON.stringify({ ok: true, skipped: "disabled" }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        }

        const efi = await getEfiAddressKeys();
        if (!efi) {
          return new Response(JSON.stringify({ ok: true, skipped: "not_configured" }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        }

        try {
          const { replenishPool, pollActivatingKeys } = await import("@/services/efi-pix-key-pool");
          const { expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys } = await import("@/services/efi-pix-key-expiration");

          const replenish = await replenishPool(db, efi, EFI_PIX_KEY_CONFIG);
          const activation = await pollActivatingKeys(db, efi, EFI_PIX_KEY_CONFIG);
          const expiration = await expireDueSessions(db);
          const deletionRequests = await requestDeletionForExpiringKeys(db, efi);
          const deletion = await pollDeletingKeys(db, efi, EFI_PIX_KEY_CONFIG);

          return new Response(JSON.stringify({ ok: true, replenish, activation, expiration, deletionRequests, deletion }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        } catch (e) {
          console.error("[cron/efi-pix-key-maintenance] falhou:", e);
          return new Response(JSON.stringify({ ok: false, error: String(e) }), {
            status: 500, headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
