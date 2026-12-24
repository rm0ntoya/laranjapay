import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { verifyCronRequest } from "@/lib/server/cron-auth";

/** Este endpoint aceita dois chamadores: o cron scheduler no EC2 do
 *  whatsapp-service (autenticado via CRON_SECRET, ver
 *  src/lib/api/admin-notificacao-teste.functions.ts) e, em ambientes sem esse
 *  EC2 configurado, QStash diretamente (assinatura upstash-signature). O
 *  CRON_SECRET é checado primeiro e independe de haver chaves QStash — os
 *  dois mecanismos convivem no mesmo endpoint. */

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

/** Mesmo handler em GET e POST: o Vercel Cron (vercel.json) invoca por GET e os
 *  schedules do QStash invocam por POST. Antes só havia POST — os crons do vercel.json
 *  nunca rodaram em produção. */
const handler = async ({ request }: { request: Request }) => {
  const authorized = await verifyCronRequest(request.clone());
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
};

export const Route = createFileRoute("/api/cron/notificacao-teste-deliver")({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
