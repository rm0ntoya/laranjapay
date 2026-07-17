// src/services/funnels/funnel-jobs.service.ts
import { and, eq, lte, inArray } from "drizzle-orm";
import type { DB } from "@/db/client";
import {
  funnelJobs,
  funnels,
  funnelSales,
  funnelSubscriptions,
  telegramContacts,
  type FunnelJob,
  type Funnel,
} from "@/db/schema";
import { renderVars } from "@/domain/funnel/variables";
import { sendMediaAssets } from "@/lib/telegram/send-media";
import { logEvent } from "./funnel-events.service";

type FunnelJobKind = FunnelJob["kind"];

/**
 * Compõe a mensagem a ser enviada: se o funil tem Modo IA ativo (e chave configurada),
 * gera um texto natural via `chatCompletion`; caso contrário (ou em qualquer falha da IA),
 * cai no `fallback` (template configurado). Nunca propaga erro — job em background não pode
 * quebrar por falha de IA (rede, timeout, resposta malformada — tudo já vira `OpenRouterError`
 * dentro de `chatCompletion`) nem por falha ao obter/descriptografar a chave via
 * `getFunnelAiApiKey` (ex.: ciphertext corrompido, `TOKEN_ENC_KEY` rotacionada sem
 * re-encriptar) — tudo dentro do mesmo try/catch, que cobre qualquer coisa mesmo assim.
 */
async function composeMessage(
  db: DB,
  funnel: Funnel,
  fallback: string,
  systemHint: string,
): Promise<string> {
  if (!funnel.aiModeEnabled) return fallback;
  try {
    const { getFunnelAiApiKey } = await import("./funnel.service");
    const apiKey = await getFunnelAiApiKey(db, funnel.id);
    if (!apiKey) return fallback;
    const { chatCompletion } = await import("@/lib/openrouter/client");
    const cfg = funnel.configJson.aiMode;
    const r = await chatCompletion(apiKey, {
      model: cfg.model,
      system: `Você se chama ${cfg.name || "a assistente"}. ${cfg.personality} ${systemHint}`,
      messages: [{ role: "user", content: "Gere a mensagem agora." }],
      tools: [],
    });
    return r.text || fallback;
  } catch {
    return fallback; // qualquer falha (decrypt da chave, rede, timeout, resposta malformada) cai pro template configurado, nunca quebra o downsell
  }
}

/** Agenda um job pendente do funil (upsell/downsell/lembrete/expiração). */
export async function scheduleJob(
  db: DB,
  input: {
    userId: string;
    funnelId: string;
    botId: string;
    contactId: string;
    saleId?: string | null;
    kind: FunnelJobKind;
    scheduledAt: Date;
    payload?: Record<string, unknown>;
  },
): Promise<FunnelJob> {
  const [job] = await db
    .insert(funnelJobs)
    .values({
      userId: input.userId,
      funnelId: input.funnelId,
      botId: input.botId,
      contactId: input.contactId,
      saleId: input.saleId ?? null,
      kind: input.kind,
      scheduledAt: input.scheduledAt,
      status: "pending",
      payloadJson: input.payload ?? {},
    })
    .returning();
  return job;
}

/**
 * Cancela jobs `pending` de um contato cujo `kind` esteja em `kinds` (e `saleId` se dado).
 * Usado ao confirmar pagamento para cancelar downsell/upsell pendentes. Retorna a quantidade cancelada.
 */
export async function cancelJobs(
  db: DB,
  input: { contactId: string; kinds: FunnelJobKind[]; saleId?: string | null },
): Promise<number> {
  if (input.kinds.length === 0) return 0;
  const conds = [
    eq(funnelJobs.contactId, input.contactId),
    eq(funnelJobs.status, "pending"),
    inArray(funnelJobs.kind, input.kinds),
  ];
  if (input.saleId) conds.push(eq(funnelJobs.saleId, input.saleId));

  const cancelled = await db
    .update(funnelJobs)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(...conds))
    .returning({ id: funnelJobs.id });
  return cancelled.length;
}

/**
 * Processa jobs `pending` vencidos (scheduledAt <= now, limit 100).
 * Para cada job: claim atômico `pending→processing` (UPDATE ... WHERE status='pending' RETURNING);
 * se nenhuma linha casar, o job já foi reivindicado por outra corrida e é pulado.
 * Erro de um job é isolado (try/catch) para não bloquear o batch (head-of-line blocking) e o job vira 'failed'.
 */
export async function processDueJobs(
  db: DB,
  now: Date = new Date(),
): Promise<{ processed: number }> {
  const due = await db
    .select()
    .from(funnelJobs)
    .where(and(eq(funnelJobs.status, "pending"), lte(funnelJobs.scheduledAt, now)))
    .limit(100);

  let processed = 0;
  for (const job of due) {
    // Claim atômico: só uma corrida consegue mudar pending→processing; as demais casam zero linhas.
    const [claimed] = await db
      .update(funnelJobs)
      .set({ status: "processing", updatedAt: new Date() })
      .where(and(eq(funnelJobs.id, job.id), eq(funnelJobs.status, "pending")))
      .returning();
    if (!claimed) continue; // já reivindicado/processado por outra corrida — pula.

    try {
      switch (claimed.kind) {
        case "upsell":
          await sendUpsellSequence(db, claimed);
          break;
        case "downsell_general":
          await sendDownsellSequence(db, claimed, "general");
          break;
        case "downsell_pix":
          await sendDownsellSequence(db, claimed, "pix");
          break;
        case "subscription_reminder":
          await sendSubscriptionReminder(db, claimed);
          break;
        case "expiration_action": {
          const subscriptionId = (claimed.payloadJson as { subscriptionId?: string })
            .subscriptionId;
          if (subscriptionId) {
            const { processarExpiracao } = await import("./funnel-subscription.service");
            await processarExpiracao(db, subscriptionId);
          }
          break;
        }
      }
      await db
        .update(funnelJobs)
        .set({ status: "done", updatedAt: new Date() })
        .where(eq(funnelJobs.id, claimed.id));
    } catch (e) {
      // Isola a falha do job (bot deletado, erro de Telegram API, etc.) para não bloquear o batch.
      console.error(`[funnel-jobs] erro ao processar job ${claimed.id}:`, e);
      await db
        .update(funnelJobs)
        .set({ status: "failed", updatedAt: new Date() })
        .where(eq(funnelJobs.id, claimed.id));
    }
    processed++;
  }
  return { processed };
}

/**
 * Envia a sequência de upsell agendada (mensagem + mídia + botões accept/refuse) via Telegram.
 * O contato (chatId) vem do contactId do job. Loga `upsell.sent`.
 */
async function sendUpsellSequence(db: DB, job: FunnelJob): Promise<void> {
  const sequenceId = (job.payloadJson as { sequenceId?: string }).sequenceId;
  if (!sequenceId) return;

  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, job.funnelId));
  if (!funnel) return;
  const seq = funnel.configJson.upsell.sequences.find((s) => s.id === sequenceId);
  if (!seq) return;

  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, job.contactId));
  if (!contact) return;

  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { token } = await getBotDecryptedToken(db, job.botId);
  const tg = telegramFor(token);

  await sendMediaAssets(tg, contact.chatId, seq.media);

  const buttons: { label: string; value: string }[] = [
    { label: seq.acceptButtonText, value: `upsell_accept:${seq.id}` },
  ];
  if (!seq.hideRefuseButton) {
    buttons.push({ label: seq.refuseButtonText, value: `upsell_refuse:${seq.id}` });
  }
  await tg.sendMessage({ chatId: contact.chatId, text: seq.message, buttons });

  await logEvent(db, {
    userId: job.userId,
    funnelId: job.funnelId,
    botId: job.botId,
    contactId: job.contactId,
    saleId: job.saleId,
    type: "upsell.sent",
    payload: { sequenceId: seq.id },
  });
}

/**
 * Envia a sequência de downsell agendada (mensagem + mídia + botões accept/refuse) via Telegram.
 * `variant='general'` busca em `downsell.generalSequences`; `'pix'` em `downsell.pixGeneratedSequences`.
 * O contato (chatId) vem do contactId do job. Loga `downsell.sent`.
 */
async function sendDownsellSequence(
  db: DB,
  job: FunnelJob,
  variant: "general" | "pix",
): Promise<void> {
  const sequenceId = (job.payloadJson as { sequenceId?: string }).sequenceId;
  if (!sequenceId) return;

  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, job.funnelId));
  if (!funnel) return;
  const list =
    variant === "general"
      ? funnel.configJson.downsell.generalSequences
      : funnel.configJson.downsell.pixGeneratedSequences;
  const seq = list.find((s) => s.id === sequenceId);
  if (!seq) return;

  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, job.contactId));
  if (!contact) return;

  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { token } = await getBotDecryptedToken(db, job.botId);
  const tg = telegramFor(token);

  await sendMediaAssets(tg, contact.chatId, seq.media);

  const buttons: { label: string; value: string }[] = [
    { label: seq.acceptButtonText, value: `downsell_accept:${seq.id}` },
  ];
  if (!seq.hideRefuseButton) {
    buttons.push({ label: seq.refuseButtonText, value: `downsell_refuse:${seq.id}` });
  }
  const text = await composeMessage(
    db,
    funnel,
    seq.message,
    "O PIX desse cliente venceu sem pagamento — gere um lembrete natural e curto, sem parecer um robô.",
  );
  await tg.sendMessage({ chatId: contact.chatId, text, buttons });

  await logEvent(db, {
    userId: job.userId,
    funnelId: job.funnelId,
    botId: job.botId,
    contactId: job.contactId,
    saleId: job.saleId,
    type: "downsell.sent",
    payload: { sequenceId: seq.id },
  });

  // Loop de repetição: só para downsell geral, reagenda enquanto não atingir o teto
  // E só se o contato ainda não tem venda paga neste funil (re-checa no disparo, não só ao agendar).
  if (variant === "general" && seq.repeatEveryHours != null) {
    const repeatCount = (job.payloadJson as { repeatCount?: number }).repeatCount ?? 0;
    if (repeatCount < seq.repeatMaxTimes) {
      const paidSales = await db
        .select({ id: funnelSales.id })
        .from(funnelSales)
        .where(
          and(
            eq(funnelSales.funnelId, job.funnelId),
            eq(funnelSales.contactId, job.contactId),
            eq(funnelSales.status, "paid"),
          ),
        )
        .limit(1);
      if (paidSales.length === 0) {
        await scheduleJob(db, {
          userId: job.userId,
          funnelId: job.funnelId,
          botId: job.botId,
          contactId: job.contactId,
          kind: "downsell_general",
          scheduledAt: new Date(Date.now() + seq.repeatEveryHours * 3600000),
          payload: { sequenceId: seq.id, repeatCount: repeatCount + 1 },
        });
      }
    }
  }
}

/**
 * Envia o lembrete de expiração de assinatura (mensagem + mídia opcional) via Telegram.
 * Carrega assinatura (payload `{subscriptionId, day}`), funil (config de lembrete), contato (chatId)
 * e bot (token). Se a assinatura não estiver mais ativa, não envia. Loga `subscription.reminder_sent`.
 */
async function sendSubscriptionReminder(db: DB, job: FunnelJob): Promise<void> {
  const { subscriptionId, day } = job.payloadJson as { subscriptionId?: string; day?: number };
  if (!subscriptionId) return;

  const [subscription] = await db
    .select()
    .from(funnelSubscriptions)
    .where(eq(funnelSubscriptions.id, subscriptionId));
  if (!subscription || subscription.status !== "active") return;

  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, job.funnelId));
  const sub = funnel?.configJson.subscription;
  if (!sub?.reminderMessage) return;

  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, job.contactId));
  if (!contact) return;

  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { token } = await getBotDecryptedToken(db, job.botId);
  const tg = telegramFor(token);

  const vars: Record<string, string> = { nome: contact.firstName ?? "", dias: String(day ?? "") };

  if (sub.reminderMedia?.url) {
    await tg.sendPhoto({
      chatId: contact.chatId,
      photoUrl: sub.reminderMedia.url,
      caption: sub.reminderMedia.caption ?? undefined,
    });
  }

  await tg.sendMessage({ chatId: contact.chatId, text: renderVars(sub.reminderMessage, vars) });

  await logEvent(db, {
    userId: job.userId,
    funnelId: job.funnelId,
    botId: job.botId,
    contactId: job.contactId,
    saleId: job.saleId,
    type: "subscription.reminder_sent",
    payload: { subscriptionId, day },
  });
}
