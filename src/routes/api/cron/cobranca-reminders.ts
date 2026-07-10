import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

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

export const Route = createFileRoute("/api/cron/cobranca-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });

        const { db } = await import("@/db/client");
        const { findDueReminders, sendReminder } = await import("@/services/cobranca-reminders");
        const { getPixProvider } = await import("@/lib/payments/instance");

        try {
          const due = await findDueReminders(db, new Date());
          let sent = 0;
          let failed = 0;
          for (const item of due) {
            try {
              const { walletFromProvider } = await import("@/lib/payments/types");
              const wallet = walletFromProvider(item.cobranca.provider);
              const pix = await getPixProvider(wallet);
              const result = await sendReminder(db, pix, item.cobranca, item.config, item.target, item.originalCobrancaId);
              if (result.sent) sent += 1;
              else failed += 1;
            } catch (e) {
              failed += 1;
              console.error("[cron/cobranca-reminders] falha ao enviar lembrete individual:", e);
            }
          }
          return new Response(JSON.stringify({ ok: true, due: due.length, sent, failed }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (e) {
          console.error("[cron/cobranca-reminders] findDueReminders falhou:", e);
          return new Response(JSON.stringify({ ok: false, error: String(e) }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
