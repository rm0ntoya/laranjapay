import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import {
  funnels,
  funnelSubscriptions,
  telegramContacts,
  type FunnelSubscription,
} from "@/db/schema";
import type { PlanConfig } from "@/domain/funnel/config-types";
import { logEvent } from "./funnel-events.service";
import { scheduleJob } from "./funnel-jobs.service";

const DAY_MS = 86_400_000;

const DURATION_DAYS: Record<string, number | null> = {
  single: null,
  lifetime: null,
  daily: 1,
  weekly: 7,
  monthly: 30,
  quarterly: 90,
  semiannual: 180,
  annual: 365,
};

/** ms do período de assinatura; `single`/`lifetime` → null (não recorrente). */
export function durationToMs(duration: PlanConfig["duration"]): number | null {
  const days = DURATION_DAYS[duration];
  return days == null ? null : days * DAY_MS;
}

/**
 * Cria ou renova a assinatura de um contato para um plano recorrente.
 *
 * - Plano não recorrente (`single`/`lifetime`): no-op, retorna null.
 * - Renovação empilha sobre o tempo restante: estende `currentPeriodEnd` a partir do
 *   MAIOR entre (now, fim atual), então renovar antes de expirar soma o período em cima
 *   do que falta — não reseta a partir de agora.
 * - Agenda jobs: `subscription_reminder` por dia em `reminderDays` (se habilitado e a data
 *   não estiver no passado) + um `expiration_action` no fim do período.
 */
export async function criarOuRenovar(
  db: DB,
  input: {
    userId: string;
    funnelId: string;
    contactId: string;
    planId: string;
    duration: PlanConfig["duration"];
  },
): Promise<FunnelSubscription | null> {
  const durationMs = durationToMs(input.duration);
  if (durationMs == null) return null; // não recorrente — nada a fazer.

  const now = Date.now();

  const [existing] = await db
    .select()
    .from(funnelSubscriptions)
    .where(
      and(
        eq(funnelSubscriptions.funnelId, input.funnelId),
        eq(funnelSubscriptions.contactId, input.contactId),
        eq(funnelSubscriptions.planId, input.planId),
        eq(funnelSubscriptions.status, "active"),
      ),
    );

  let subscription: FunnelSubscription;
  if (existing) {
    const base = Math.max(now, new Date(existing.currentPeriodEnd).getTime());
    const [updated] = await db
      .update(funnelSubscriptions)
      .set({ currentPeriodEnd: new Date(base + durationMs), updatedAt: new Date() })
      .where(eq(funnelSubscriptions.id, existing.id))
      .returning();
    subscription = updated;
  } else {
    const [created] = await db
      .insert(funnelSubscriptions)
      .values({
        userId: input.userId,
        funnelId: input.funnelId,
        contactId: input.contactId,
        planId: input.planId,
        status: "active",
        currentPeriodEnd: new Date(now + durationMs),
      })
      .returning();
    subscription = created;
  }

  // botId vem do contato (necessário para agendar jobs do funil).
  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, input.contactId));
  if (!contact) return subscription;

  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, input.funnelId));
  const sub = funnel?.configJson.subscription;
  const periodEnd = new Date(subscription.currentPeriodEnd).getTime();

  if (sub?.remindersBeforeExpirationEnabled) {
    for (const day of sub.reminderDays) {
      const at = periodEnd - day * DAY_MS;
      if (at <= now) continue; // já passou — não agenda lembrete no passado.
      await scheduleJob(db, {
        userId: input.userId,
        funnelId: input.funnelId,
        botId: contact.botId,
        contactId: input.contactId,
        kind: "subscription_reminder",
        scheduledAt: new Date(at),
        payload: { subscriptionId: subscription.id, day },
      });
    }
  }

  await scheduleJob(db, {
    userId: input.userId,
    funnelId: input.funnelId,
    botId: contact.botId,
    contactId: input.contactId,
    kind: "expiration_action",
    scheduledAt: new Date(periodEnd),
    payload: { subscriptionId: subscription.id },
  });

  return subscription;
}

/**
 * Processa a expiração de uma assinatura: marca `expired`, executa as `expirationActions`
 * (best-effort) e envia a `expirationMessage` se habilitada.
 *
 * `kickFromGroup` remove o membro de verdade via `tg.kickMember` quando o plano da assinatura
 * tem um delivery de grupo/canal (`telegram_group`/`telegram_channel`) com `chatId`.
 * `removeVipStatus`/`markAsNonVip` permanecem log-only (não há API de "status VIP" no Telegram).
 * Cada ação é isolada em try/catch: a falha de uma não impede as outras nem a mensagem de
 * expiração. Logamos um evento `subscription.expiration_action` por ação habilitada.
 */
export async function processarExpiracao(db: DB, subscriptionId: string): Promise<void> {
  const [subscription] = await db
    .select()
    .from(funnelSubscriptions)
    .where(eq(funnelSubscriptions.id, subscriptionId));
  if (!subscription) return;

  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, subscription.funnelId));
  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, subscription.contactId));

  await db
    .update(funnelSubscriptions)
    .set({ status: "expired", updatedAt: new Date() })
    .where(eq(funnelSubscriptions.id, subscription.id));

  const sub = funnel?.configJson.subscription;
  if (!sub) return;

  const actions = sub.expirationActions;
  const enabledActions = (["kickFromGroup", "removeVipStatus", "markAsNonVip"] as const).filter(
    (a) => actions[a],
  );
  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const plan = funnel?.configJson.plans.find((p) => p.id === subscription.planId);

  for (const action of enabledActions) {
    try {
      if (
        action === "kickFromGroup" &&
        contact &&
        plan?.delivery &&
        (plan.delivery.type === "telegram_group" || plan.delivery.type === "telegram_channel") &&
        plan.delivery.chatId
      ) {
        const { token } = await getBotDecryptedToken(db, contact.botId);
        const tg = telegramFor(token);
        await tg.kickMember(plan.delivery.chatId, contact.telegramUserId);
      }
      // removeVipStatus/markAsNonVip: sem API de "status VIP" própria no Telegram — best-effort/log.
    } catch (e) {
      console.error(`[funnel-subscription] acao de expiracao '${action}' falhou`, e);
    }
    await logEvent(db, {
      userId: subscription.userId,
      funnelId: subscription.funnelId,
      botId: contact?.botId ?? null,
      contactId: subscription.contactId,
      type: "subscription.expiration_action",
      payload: { action, subscriptionId: subscription.id },
    });
  }

  if (sub.expirationMessageEnabled && sub.expirationMessage && contact) {
    const { getBotDecryptedToken } = await import("@/services/telegram-bot");
    const { telegramFor } = await import("@/lib/telegram/client");
    const { token } = await getBotDecryptedToken(db, contact.botId);
    const tg = telegramFor(token);
    await tg.sendMessage({ chatId: contact.chatId, text: sub.expirationMessage });
  }
}
