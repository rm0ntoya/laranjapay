import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth-middleware";

export const criarBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ name: z.string().min(1).max(80), token: z.string().min(10).max(120) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { telegramFor } = await import("@/lib/telegram/client");
    const { criarBot } = await import("@/services/telegram-bot");
    return criarBot(getDb(), telegramFor(data.token), { userId: context.userId, ...data });
  });

export const listarBotsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { listarBots } = await import("@/services/telegram-bot");
    return listarBots(getDb(), context.userId);
  });

export const obterBotFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { obterBot } = await import("@/services/telegram-bot");
    return obterBot(getDb(), context.userId, data.botId);
  });

export const pausarBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid(), status: z.enum(["active", "paused"]) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { pausarBot } = await import("@/services/telegram-bot");
    return pausarBot(getDb(), context.userId, data.botId, data.status);
  });

export const excluirBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { excluirBot } = await import("@/services/telegram-bot");
    await excluirBot(getDb(), context.userId, data.botId);
    return { ok: true as const };
  });

export const setupWebhookFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { setupWebhook } = await import("@/services/telegram-bot");
    return setupWebhook(getDb(), context.userId, data.botId);
  });

export const listarChatsBotFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { listarChatsDoBot } = await import("@/services/telegram-bot-chats.service");
    return listarChatsDoBot(getDb(), context.userId, data.botId);
  });

export const atualizarChatsBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { atualizarChatsDoBot } = await import("@/services/telegram-bot-chats.service");
    const { getBotDecryptedToken } = await import("@/services/telegram-bot");
    const { telegramFor } = await import("@/lib/telegram/client");
    const db = getDb();
    const { token } = await getBotDecryptedToken(db, data.botId);
    await atualizarChatsDoBot(db, telegramFor(token), context.userId, data.botId);
    return { ok: true as const };
  });
