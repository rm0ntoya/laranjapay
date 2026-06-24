import { eq, and } from "drizzle-orm";
import type { DB } from "@/db/client";
import { funnels, funnelBots, telegramBots, type Funnel } from "@/db/schema";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { validateFunnelConfig } from "@/domain/funnel/config-schema";
import { DomainError, NotFoundError } from "@/lib/errors";
import { requireFunnelOwned } from "./funnel.service";

export async function atualizarConfig(
  db: DB,
  userId: string,
  funnelId: string,
  config: FunnelConfig,
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const v = validateFunnelConfig(config);
  if (!v.ok) throw new DomainError(`config inválida: ${v.error}`, "INVALID_CONFIG");
  const [f] = await db
    .update(funnels)
    .set({ configJson: v.data, updatedAt: new Date() })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

export async function listarBotsDoFunnel(
  db: DB,
  userId: string,
  funnelId: string,
): Promise<string[]> {
  await requireFunnelOwned(db, userId, funnelId);
  const rows = await db
    .select({ botId: funnelBots.botId })
    .from(funnelBots)
    .where(eq(funnelBots.funnelId, funnelId));
  return rows.map((r) => r.botId);
}

export async function vincularBot(
  db: DB,
  userId: string,
  funnelId: string,
  botId: string,
): Promise<void> {
  const funnel = await requireFunnelOwned(db, userId, funnelId);
  const [bot] = await db
    .select()
    .from(telegramBots)
    .where(and(eq(telegramBots.id, botId), eq(telegramBots.userId, userId)));
  if (!bot) throw new NotFoundError("bot não encontrado");
  const current = await db
    .select({ botId: funnelBots.botId })
    .from(funnelBots)
    .where(eq(funnelBots.funnelId, funnelId));
  if (current.some((c) => c.botId === botId)) return; // idempotente
  const linkedIds = funnel.configJson.bots.linkedBotIds;
  if (linkedIds.length >= 5 || current.length >= 5)
    throw new DomainError("máximo de 5 bots por funil", "BOT_LIMIT");
  await db.insert(funnelBots).values({ userId, funnelId, botId });
  const ids = [...new Set([...current.map((c) => c.botId), ...linkedIds, botId])];
  const cfg: FunnelConfig = {
    ...funnel.configJson,
    bots: { ...funnel.configJson.bots, linkedBotIds: ids },
  };
  await db
    .update(funnels)
    .set({ configJson: cfg, updatedAt: new Date() })
    .where(eq(funnels.id, funnelId));
}

export async function desvincularBot(
  db: DB,
  userId: string,
  funnelId: string,
  botId: string,
): Promise<void> {
  const funnel = await requireFunnelOwned(db, userId, funnelId);
  await db
    .delete(funnelBots)
    .where(and(eq(funnelBots.funnelId, funnelId), eq(funnelBots.botId, botId)));
  const ids = funnel.configJson.bots.linkedBotIds.filter((x) => x !== botId);
  const cfg: FunnelConfig = {
    ...funnel.configJson,
    bots: { ...funnel.configJson.bots, linkedBotIds: ids },
  };
  await db
    .update(funnels)
    .set({ configJson: cfg, updatedAt: new Date() })
    .where(eq(funnels.id, funnelId));
}
