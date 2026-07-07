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

interface NotificacaoTestePayload {
  userId: string;
  canal: "ambos" | "expo" | "webpush";
  title: string;
  body: string;
}

function isValidPayload(v: unknown): v is NotificacaoTestePayload {
  const p = v as Partial<NotificacaoTestePayload> | null;
  return (
    !!p &&
    typeof p.userId === "string" &&
    typeof p.title === "string" &&
    typeof p.body === "string" &&
    (p.canal === "ambos" || p.canal === "expo" || p.canal === "webpush")
  );
}

export const Route = createFileRoute("/api/cron/notificacao-teste-deliver")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });

        const payload: unknown = await request.json().catch(() => null);
        if (!isValidPayload(payload)) {
          return new Response(JSON.stringify({ ok: false, error: "payload inválido" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const { getDb } = await import("@/lib/server/db.server");
        const db = getDb();

        if (payload.canal !== "webpush") {
          try {
            const { sendPushToUser } = await import("@/services/push");
            await sendPushToUser(db, payload.userId, payload.title, payload.body);
          } catch (e) {
            console.error("[cron/notificacao-teste-deliver] expo push falhou:", e);
          }
        }
        if (payload.canal !== "expo") {
          try {
            const { sendWebPushToUser } = await import("@/services/web-push");
            await sendWebPushToUser(db, payload.userId, payload.title, payload.body);
          } catch (e) {
            console.error("[cron/notificacao-teste-deliver] web push falhou:", e);
          }
        }

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
