import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

export const Route = createFileRoute("/api/telegram/webhook/$botId/$secret")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const rawBody = await request.text();
        const { db } = await import("@/db/client");
        const { handleFunnelWebhook } = await import("@/services/telegram/funnel-webhook.service");
        const { status } = await handleFunnelWebhook(db, {
          botId: params.botId,
          secret: params.secret,
          secretHeader: request.headers.get("x-telegram-bot-api-secret-token"),
          rawBody,
        });
        return new Response(JSON.stringify({ ok: status === 200 }), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
