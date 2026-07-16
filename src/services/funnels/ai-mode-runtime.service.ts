// src/services/funnels/ai-mode-runtime.service.ts
//
// Motor de conversa do "Modo IA": recebe eventos do webhook do Telegram e,
// em vez de seguir o fluxo determinístico do funil clássico, conversa com o
// cliente via LLM (OpenRouter) com tool-calling. As tools que geram venda/PIX
// recebem SOMENTE identificadores do modelo (planId/packId/includeOrderBump) e
// recalculam o valor real a partir da config server-side do funil — o texto ou
// qualquer número que o modelo mencione NUNCA influencia o valor cobrado.
//
// Resiliência (instrução do usuário: "nunca deixe erro sem tratamento"):
//   - cada modelo da lista de tentativas é executado dentro de try/catch
//     individual; qualquer erro (OpenRouterError, bug no executeTool, erro de
//     DB) apenas pula pro próximo modelo, nunca sobe pro webhook;
//   - se TODOS os modelos falharem, o contato é marcado como degradado
//     (ai_degraded_at) e o evento é reprocessado pelo motor clássico
//     (handleFunnelEvent) — o cliente sempre recebe ALGUMA resposta.
import { eq, and, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { NormalizedEvent, TelegramClient } from "@/lib/telegram/types";
import { telegramContacts, messageLogs, type Funnel } from "@/db/schema";
import { getActiveFunnelForBot } from "./funnel-runtime.service";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";
import type { Tool, ChatMessage, ToolCall } from "@/lib/openrouter/client";
import type { SaleItem } from "@/domain/funnel/config-types";

const HISTORY_LIMIT = 20;
const MAX_RETRY_MODELS = 2;

const TOOLS: Tool[] = [
  { name: "list_plans", description: "Mostra os planos disponíveis pro cliente escolher.", parameters: { type: "object", properties: {} } },
  {
    name: "generate_pix",
    description: "Gera a cobrança PIX de um plano escolhido pelo cliente. NUNCA calcule valor você mesmo — esta tool retorna o valor real.",
    parameters: {
      type: "object",
      properties: {
        planId: { type: "string", description: "id do plano escolhido" },
        includeOrderBump: { type: "boolean", description: "true se o cliente aceitou a oferta adicional (order bump)" },
      },
      required: ["planId"],
    },
  },
  { name: "list_packs", description: "Mostra os packs (produtos avulsos) disponíveis.", parameters: { type: "object", properties: {} } },
  {
    name: "select_pack",
    description: "Gera a cobrança PIX de um pack escolhido.",
    parameters: { type: "object", properties: { packId: { type: "string" } }, required: ["packId"] },
  },
  { name: "send_preview_media", description: "Envia as prévias de mídia configuradas pro plano em foco na conversa.", parameters: { type: "object", properties: { planId: { type: "string" } }, required: ["planId"] } },
  { name: "get_ranking", description: "Mostra o ranking de top assinantes, se o cliente perguntar.", parameters: { type: "object", properties: {} } },
];

function buildSystemPrompt(funnelConfig: ReturnType<typeof normalizeFunnelConfig>, aiName: string, personality: string): string {
  const cfg = funnelConfig;
  const planos = cfg.plans
    .map((p) => `- ${p.name}: R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")} (${p.duration})`)
    .join("\n") || "(nenhum plano configurado ainda)";
  const bump = cfg.orderBump.initial.enabled
    ? `Order bump ativo: ofereça "${cfg.orderBump.initial.name}" (R$ ${(cfg.orderBump.initial.priceCents / 100).toFixed(2).replace(".", ",")}) logo depois que o cliente escolher um plano, antes de gerar o PIX.`
    : "Sem order bump configurado.";
  const packs = cfg.packs.enabled
    ? cfg.packs.items.filter((p) => p.enabled).map((p) => `- ${p.name}: R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`).join("\n")
    : "(packs desativados)";

  return [
    `Você se chama ${aiName || "a assistente"}.`,
    personality ? `Personalidade: ${personality}` : "",
    "Você vende planos por conversa natural no Telegram. NUNCA diga que gerou um PIX sem chamar a tool generate_pix. NUNCA invente preço — os valores abaixo são os únicos válidos, mas a tool sempre recalcula por segurança.",
    `Planos disponíveis:\n${planos}`,
    bump,
    `Packs (produtos avulsos):\n${packs}`,
  ].filter(Boolean).join("\n\n");
}

async function loadHistory(db: DB, botId: string, chatId: string): Promise<ChatMessage[]> {
  const rows = await db
    .select()
    .from(messageLogs)
    .where(and(eq(messageLogs.botId, botId), eq(messageLogs.chatId, chatId)))
    .orderBy(desc(messageLogs.createdAt))
    .limit(HISTORY_LIMIT);
  return rows.reverse().map((r) => {
    const content = r.contentJson as { text?: string };
    return { role: r.direction === "in" ? "user" : "assistant", content: content.text ?? "" } as ChatMessage;
  });
}

async function executeTool(
  db: DB,
  ctx: { funnel: Funnel; cfg: ReturnType<typeof normalizeFunnelConfig>; botId: string; chatId: string; contactId: string; tg: TelegramClient },
  call: ToolCall,
): Promise<string> {
  const { funnel, cfg, botId, chatId, contactId, tg } = ctx;

  if (call.name === "list_plans") {
    const buttons = cfg.plans.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`, value: `plan:${p.id}` }));
    await tg.sendMessage({ chatId, text: "Aqui estão nossos planos:", buttons });
    return JSON.stringify({ plans: cfg.plans.map((p) => ({ id: p.id, name: p.name, priceCents: p.priceCents })) });
  }

  if (call.name === "generate_pix") {
    const planId = String(call.arguments.planId ?? "");
    const includeOrderBump = !!call.arguments.includeOrderBump;
    const plan = cfg.plans.find((p) => p.id === planId);
    if (!plan) return JSON.stringify({ error: "plano não encontrado" });
    const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
    const { getPix } = await import("@/lib/payments/instance");
    const pix = await getPix();
    const items: SaleItem[] = [{ id: plan.id, type: "plan", name: plan.name, priceCents: plan.priceCents, quantity: 1 }];
    if (includeOrderBump && cfg.orderBump.initial.enabled) {
      items.push({ id: `bump:${plan.id}`, type: "order_bump", name: cfg.orderBump.initial.name, priceCents: cfg.orderBump.initial.priceCents, quantity: 1 });
    }
    const sale = await criarCarrinho(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId, source: "main_plan", planId, items });
    const withPix = await gerarPix(db, pix, sale.id);
    const total = `R$ ${(withPix.totalCents / 100).toFixed(2).replace(".", ",")}`;
    await tg.sendMessage({ chatId, text: `Código PIX copia-e-cola:\n${withPix.pixCopyPaste ?? ""}\n\nTotal: ${total}` });
    return JSON.stringify({ saleId: sale.id, totalCents: withPix.totalCents, pixCopyPaste: withPix.pixCopyPaste });
  }

  if (call.name === "list_packs") {
    if (!cfg.packs.enabled) return JSON.stringify({ packs: [] });
    const enabled = cfg.packs.items.filter((p) => p.enabled);
    const buttons = enabled.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`, value: `pack:${p.id}` }));
    await tg.sendMessage({ chatId, text: "Nossos packs:", buttons });
    return JSON.stringify({ packs: enabled.map((p) => ({ id: p.id, name: p.name, priceCents: p.priceCents })) });
  }

  if (call.name === "select_pack") {
    const packId = String(call.arguments.packId ?? "");
    const pack = cfg.packs.items.find((p) => p.id === packId && p.enabled);
    if (!pack) return JSON.stringify({ error: "pack não encontrado" });
    const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
    const { getPix } = await import("@/lib/payments/instance");
    const pix = await getPix();
    const sale = await criarCarrinho(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId, source: "pack", packId: pack.id, items: [{ id: pack.id, type: "pack", name: pack.name, priceCents: pack.priceCents, quantity: 1 }] });
    const withPix = await gerarPix(db, pix, sale.id);
    await tg.sendMessage({ chatId, text: `Código PIX copia-e-cola:\n${withPix.pixCopyPaste ?? ""}` });
    return JSON.stringify({ saleId: sale.id, totalCents: withPix.totalCents });
  }

  if (call.name === "send_preview_media") {
    const planId = String(call.arguments.planId ?? "");
    const plan = cfg.plans.find((p) => p.id === planId);
    const media = plan?.customOrderBump?.media ?? [];
    if (media.length > 0) {
      const { sendMediaAssets } = await import("@/lib/telegram/send-media");
      await sendMediaAssets(tg, chatId, media);
    }
    return JSON.stringify({ sent: media.length });
  }

  if (call.name === "get_ranking") {
    if (!cfg.ranking.enabled) return JSON.stringify({ enabled: false });
    const { topAssinantes } = await import("./funnel-analytics.service");
    const entries = await topAssinantes(db, { funnelId: funnel.id, criteria: cfg.ranking.criteria, period: cfg.ranking.period, limit: cfg.ranking.limit });
    return JSON.stringify({ entries });
  }

  return JSON.stringify({ error: "tool desconhecida" });
}

async function markDegraded(db: DB, contactId: string): Promise<void> {
  await db.update(telegramContacts).set({ aiDegradedAt: new Date() }).where(eq(telegramContacts.id, contactId));
}

export async function handleAiModeEvent(db: DB, input: { botId: string; ev: NormalizedEvent }): Promise<void> {
  const { botId, ev } = input;
  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { upsertContact } = await import("./funnel-events.service");
  const { getFunnelAiApiKey } = await import("./funnel.service");
  const { chatCompletion } = await import("@/lib/openrouter/client");
  const { pickRetryModels } = await import("@/lib/openrouter/model-catalog");
  const { handleFunnelEvent } = await import("./funnel-runtime.service");

  const funnel = await getActiveFunnelForBot(db, botId);
  if (!funnel) return;
  const cfg = normalizeFunnelConfig(funnel.configJson);
  const contact = await upsertContact(db, { userId: funnel.userId, botId, ev });

  if (contact.aiDegradedAt) {
    await handleFunnelEvent(db, { botId, ev });
    return;
  }

  const apiKey = await getFunnelAiApiKey(db, funnel.id);
  if (!apiKey) {
    await handleFunnelEvent(db, { botId, ev });
    return;
  }

  const { token } = await getBotDecryptedToken(db, botId);
  const tg = telegramFor(token);
  const history = await loadHistory(db, botId, ev.chatId);
  const userText = ev.text ?? ev.callbackData ?? "";
  history.push({ role: "user", content: userText });
  // A mensagem recebida ("in") já foi logada por funnel-webhook.service.ts ANTES de
  // despachar pra cá (ver Task 8) — só logamos "out" (nossa própria resposta) aqui,
  // pra não duplicar a mesma mensagem duas vezes no histórico.

  const system = buildSystemPrompt(cfg, cfg.aiMode.name, cfg.aiMode.personality);
  const modelsToTry = [cfg.aiMode.model, ...(cfg.aiMode.autoRetryEnabled ? pickRetryModels([cfg.aiMode.model], MAX_RETRY_MODELS) : [])];

  await tg.sendChatAction(ev.chatId, "typing");

  for (const model of modelsToTry) {
    try {
      const result = await chatCompletion(apiKey, { model, system, messages: history, tools: TOOLS });
      let finalText = result.text;

      for (const call of result.toolCalls) {
        const toolResult = await executeTool(db, { funnel, cfg, botId, chatId: ev.chatId, contactId: contact.id, tg }, call);
        history.push({ role: "assistant", content: "", name: call.name });
        history.push({ role: "tool", content: toolResult, toolCallId: call.id });
      }

      if (result.toolCalls.length > 0) {
        const followUp = await chatCompletion(apiKey, { model, system, messages: history, tools: TOOLS });
        finalText = followUp.text;
      }

      if (finalText) {
        await tg.sendMessage({ chatId: ev.chatId, text: finalText });
        const { logOutboundMessage } = await import("@/services/telegram/funnel-webhook.service");
        await logOutboundMessage(db, { botId, chatId: ev.chatId, kind: "text", contentJson: { text: finalText } });
      }
      return;
    } catch {
      continue; // tenta o próximo modelo da lista — nenhum erro sobe pro webhook
    }
  }

  // Todas as tentativas falharam: degrada o contato e processa esta mensagem pelo motor clássico.
  await markDegraded(db, contact.id);
  await handleFunnelEvent(db, { botId, ev });
}
