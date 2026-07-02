import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

// Cópia intencional de verifyQStashSignature (mesmo padrão dos demais crons deste
// diretório — cobranca-reminders.ts, flow-jobs.ts, broadcast-whatsapp.ts — não há
// util compartilhado).
async function verifyQStashSignature(request: Request): Promise<boolean> {
  const currentKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextKey = process.env.QSTASH_NEXT_SIGNING_KEY;

  if (!currentKey && !nextKey) {
    // No QStash keys configured — fall back to CRON_SECRET
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return true;
    return request.headers.get("authorization") === `Bearer ${cronSecret}`;
  }

  const signature = request.headers.get("upstash-signature");
  if (!signature) return false;

  const body = await request.text();
  const url = request.url;

  for (const key of [currentKey, nextKey].filter(Boolean) as string[]) {
    try {
      const [header, payload, sig] = signature.split(".");
      const data = `${header}.${payload}`;
      const encoder = new TextEncoder();
      const cryptoKey = await crypto.subtle.importKey(
        "raw",
        encoder.encode(key),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"],
      );
      const sigBytes = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
        c.charCodeAt(0),
      );
      const valid = await crypto.subtle.verify("HMAC", cryptoKey, sigBytes, encoder.encode(data));
      if (valid) return true;
    } catch {
      // try next key
    }
  }
  return false;
}

export const Route = createFileRoute("/api/cron/broadcast-email")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });

        const { db } = await import("@/db/client");
        const { findNextActiveEmailBroadcast, processarLoteBroadcastEmail } = await import(
          "@/services/broadcast-email"
        );

        try {
          const broadcast = await findNextActiveEmailBroadcast(db);
          if (!broadcast) {
            return new Response(JSON.stringify({ ok: true, active: false }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          const result = await processarLoteBroadcastEmail(db, broadcast.id);
          return new Response(JSON.stringify({ ok: true, active: true, ...result }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (e) {
          console.error("[cron/broadcast-email] falhou:", e);
          return new Response(JSON.stringify({ ok: false, error: String(e) }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
