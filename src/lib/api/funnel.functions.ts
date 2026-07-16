import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth-middleware";

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };
type SerializableFunnel = Record<string, JsonValue>;

/**
 * Redige `aiApiKeyEncrypted` antes de expor um Funnel ao cliente. Reexporta o
 * `toClientFunnel` do service layer (fonte da verdade da redação de segredo)
 * para todos os handlers deste arquivo usarem de forma consistente.
 */
async function toClientFunnel(f: Record<string, unknown>): Promise<SerializableFunnel> {
  const { toClientFunnel: redact } = await import("@/services/funnels/funnel.service");
  return redact(f as { aiApiKeyEncrypted?: string | null }) as unknown as SerializableFunnel;
}

export const createFunnelFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(
    z.object({
      name: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
      country: z.enum(["BR", "GLOBAL"]).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { criarFunnel } = await import("@/services/funnels/funnel.service");
    const f = await criarFunnel(getDb(), {
      userId: context.userId,
      ...data,
    });
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });

export const listFunnelsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { listarFunnels } = await import("@/services/funnels/funnel.service");
    const rows = await listarFunnels(getDb(), context.userId);
    return Promise.all(rows.map((f) => toClientFunnel(f as unknown as Record<string, unknown>)));
  });

export const getFunnelFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { obterFunnel } = await import("@/services/funnels/funnel.service");
    const f = await obterFunnel(getDb(), context.userId, data.funnelId);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });

export const updateFunnelConfigFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), config: z.unknown() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { atualizarConfig } = await import("@/services/funnels/funnel-config.service");
    const { validateFunnelConfig } = await import("@/domain/funnel/config-schema");
    const v = validateFunnelConfig(data.config);
    if (!v.ok) {
      const { DomainError } = await import("@/lib/errors");
      throw new DomainError(`config inválida: ${v.error}`, "INVALID_CONFIG");
    }
    const f = await atualizarConfig(getDb(), context.userId, data.funnelId, v.data);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });

export const updateFunnelStatusFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(
    z.object({
      funnelId: z.string().uuid(),
      status: z.enum(["draft", "active", "paused", "archived"]),
    }),
  )
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { atualizarStatus } = await import("@/services/funnels/funnel.service");
    const f = await atualizarStatus(getDb(), context.userId, data.funnelId, data.status);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });

export const duplicateFunnelFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { duplicarFunnel } = await import("@/services/funnels/funnel.service");
    const f = await duplicarFunnel(getDb(), context.userId, data.funnelId);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });

export const deleteFunnelFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { arquivarFunnel } = await import("@/services/funnels/funnel.service");
    await arquivarFunnel(getDb(), context.userId, data.funnelId);
    return { ok: true as const };
  });

export const funnelLinkBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { vincularBot } = await import("@/services/funnels/funnel-config.service");
    await vincularBot(getDb(), context.userId, data.funnelId, data.botId);
    return { ok: true as const };
  });

export const funnelUnlinkBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { desvincularBot } = await import("@/services/funnels/funnel-config.service");
    await desvincularBot(getDb(), context.userId, data.funnelId, data.botId);
    return { ok: true as const };
  });

export const getFunnelAnalyticsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(
    z.object({
      funnelId: z.string().uuid(),
      period: z.enum(["today", "yesterday", "7d", "30d", "month", "custom"]),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { funnelMetrics } = await import("@/services/funnels/funnel-analytics.service");
    const now = new Date();
    let from: Date;
    let to: Date = now;
    switch (data.period) {
      case "today":
        from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case "yesterday": {
        const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        from = y;
        to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      }
      case "7d":
        from = new Date(now.getTime() - 7 * 86400000);
        break;
      case "30d":
        from = new Date(now.getTime() - 30 * 86400000);
        break;
      case "month":
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case "custom":
        if (!data.from || !data.to) {
          const { DomainError } = await import("@/lib/errors");
          throw new DomainError("period custom requer from/to", "INVALID_PERIOD");
        }
        from = new Date(data.from);
        to = new Date(data.to);
        break;
    }
    return funnelMetrics(getDb(), { userId: context.userId, funnelId: data.funnelId, from, to });
  });

export const testarPermissaoGrupoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), chatId: z.string().min(1) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { obterFunnel } = await import("@/services/funnels/funnel.service");
    const { getBotDecryptedToken } = await import("@/services/telegram-bot");
    const { telegramFor } = await import("@/lib/telegram/client");
    const { DomainError } = await import("@/lib/errors");
    const db = getDb();
    const funnel = await obterFunnel(db, context.userId, data.funnelId);
    const botId = funnel.configJson.bots.linkedBotIds[0];
    if (!botId) throw new DomainError("nenhum bot vinculado a este funil", "NO_BOT_LINKED");
    const { bot, token } = await getBotDecryptedToken(db, botId);
    const tg = telegramFor(token);
    try {
      const r = await tg.getChatMember(data.chatId, bot.telegramBotId ?? "");
      return {
        isAdmin: r.status === "administrator" || r.status === "creator",
        canInviteUsers: r.canInviteUsers ?? false,
        canRestrictMembers: r.canRestrictMembers ?? false,
      };
    } catch {
      return { isAdmin: false, canInviteUsers: false, canRestrictMembers: false };
    }
  });

export const setAiModeEnabledFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { setAiModeEnabled } = await import("@/services/funnels/funnel.service");
    const f = await setAiModeEnabled(getDb(), context.userId, data.funnelId, data.enabled);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });

export const setAiApiKeyFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), apiKey: z.string().min(1) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { setAiApiKey } = await import("@/services/funnels/funnel.service");
    const f = await setAiApiKey(getDb(), context.userId, data.funnelId, data.apiKey);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });
