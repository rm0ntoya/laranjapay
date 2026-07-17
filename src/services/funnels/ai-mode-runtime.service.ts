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
import type { NormalizedEvent, TelegramClient, SendMessageInput } from "@/lib/telegram/types";
import { telegramContacts, messageLogs, type Funnel } from "@/db/schema";
import { getActiveFunnelForBot } from "./funnel-runtime.service";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";
import type { Tool, ChatMessage, ToolCall } from "@/lib/openrouter/client";
import type { SaleItem } from "@/domain/funnel/config-types";

const HISTORY_LIMIT = 20;
const MAX_RETRY_MODELS = 2;

// --- Rede de segurança de ENTREGA (não confundir com o retry de MODELO acima) ---
//
// O retry de modelo (MAX_RETRY_MODELS / modelsToTry) trata falha na CHAMADA à IA
// (chatCompletion lançando OpenRouterError). Isso aqui é outra camada, para
// depois que a IA já respondeu com sucesso: o texto gerado (pela IA ou por uma
// tool) pode falhar ao ser ENTREGUE no Telegram — texto acima de 4096 caracteres
// (limite duro do Bot API do Telegram) ou um blip transitório de rede/5xx.
// Retentar a ENTREGA de um texto já decidido nunca cria uma segunda venda/PIX —
// diferente do retry de modelo, é sempre seguro re-tentar aqui.
const TELEGRAM_MESSAGE_LIMIT = 4096;
const SEND_MAX_ATTEMPTS = 3; // 1 tentativa inicial + 2 retries
const SEND_RETRY_DELAY_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Formatação MarkdownV2 do Telegram (só negrito) ---
//
// Os modelos naturalmente escrevem negrito com a sintaxe Markdown de asterisco
// duplo (`**Plano 001**`). O Telegram só renderiza negrito no modo MarkdownV2, que
// usa asterisco ÚNICO (`*negrito*`) e exige ESCAPAR um conjunto específico de
// caracteres especiais em QUALQUER trecho que não seja marcador de formatação — se
// um `.` / `!` / `-` etc. aparecer sem escape, a Bot API rejeita a mensagem inteira
// com 400. `toTelegramMarkdownV2` faz exatamente e só isso: converte `**x**` em
// `*x*` e escapa todo o resto. Escopo deliberadamente estreito (só negrito) — é a
// única formatação que esses modelos produzem na prática.
const MDV2_SPECIAL = /[_*[\]()~`>#+\-=|{}.!\\]/g;
function escapeMdV2(s: string): string {
  return s.replace(MDV2_SPECIAL, (c) => `\\${c}`);
}
/** Remove os escapes do MarkdownV2 pra recuperar o texto legível (usado no fallback
 *  plano e no que é logado no histórico). `*x*` de negrito vira literal `*x*`. */
function unescapeMdV2(s: string): string {
  return s.replace(/\\([_*[\]()~`>#+\-=|{}.!\\])/g, "$1");
}
export function toTelegramMarkdownV2(text: string): string {
  // split com grupo de captura: índices pares = fora do negrito, ímpares = miolo do negrito.
  const parts = text.split(/\*\*([\s\S]+?)\*\*/g);
  let out = "";
  for (let i = 0; i < parts.length; i++) {
    out += i % 2 === 0 ? escapeMdV2(parts[i]) : `*${escapeMdV2(parts[i])}*`;
  }
  return out;
}

/**
 * Quebra `text` em pedaços <= `limit` caracteres (limite do Telegram é 4096).
 * Prefere cortar em fronteira de parágrafo (\n\n) ou de frase (". ", "! ", "? ",
 * "\n") perto do limite; se não achar nenhuma fronteira razoável perto o
 * suficiente do limite (metade final da janela), corta seco no limite.
 */
export function splitIntoTelegramChunks(text: string, limit = TELEGRAM_MESSAGE_LIMIT): string[] {
  if (text.length <= limit) return [text];
  const chunks: string[] = [];
  let rest = text;
  const minBoundary = Math.floor(limit * 0.5);
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    let cut = window.lastIndexOf("\n\n");
    if (cut >= minBoundary) {
      cut += 2; // inclui a quebra dupla no pedaço atual
    } else {
      const sentenceEnd = Math.max(
        window.lastIndexOf(". "),
        window.lastIndexOf("! "),
        window.lastIndexOf("? "),
        window.lastIndexOf("\n"),
      );
      cut = sentenceEnd >= minBoundary ? sentenceEnd + 1 : -1;
    }
    if (cut <= 0 || cut > limit) cut = limit; // sem fronteira boa por perto: corte seco
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest.length > 0) chunks.push(rest);
  return chunks;
}

/**
 * Envia `text` ao Telegram com rede de segurança de entrega: quebra em pedaços
 * dentro do limite de 4096 caracteres (cada pedaço vira uma mensagem separada,
 * já que o Telegram não manda "várias bolhas" numa chamada só) e, por pedaço,
 * tenta a entrega até SEND_MAX_ATTEMPTS vezes com um delay curto entre
 * tentativas. Isso é só sobre a ENTREGA de um texto já decidido — nunca invoca
 * chatCompletion nem re-executa lógica de tool, então é seguro chamar livremente
 * independente do estado toolExecuted/money-safety do turno.
 *
 * Se todas as tentativas de um pedaço falharem (Telegram fora do ar, chat
 * bloqueado, bot expulso etc.), loga e para (best-effort) em vez de lançar —
 * nunca deixamos uma falha de entrega estourar pro catch externo do loop de
 * modelos, que existe pra outra finalidade (money-safety) e não deve ser
 * disparado por um problema de entrega.
 *
 * `parseMode: "MarkdownV2"` liga a formatação de negrito do modelo. Como escapar
 * MarkdownV2 é intrinsecamente arriscado (um bug no escaper produz texto que o
 * Telegram rejeita com 400 — um erro NÃO transitório, que os 3 retries repetiriam
 * idêntico e depois desistiriam em silêncio, exatamente a "trava" que estamos
 * consertando), toda mensagem enviada COM parseMode tem uma rede de segurança: se
 * as 3 tentativas formatadas falharem, faz UMA última tentativa em texto plano (sem
 * parseMode) antes de desistir. Assim o usuário sempre recebe ALGO, mesmo que a
 * formatação esteja bugada. O texto é escapado e quebrado JÁ no formato de fio, pra
 * cada pedaço enviado respeitar o limite de 4096 mesmo depois dos escapes.
 *
 * Retorna os pedaços que foram efetivamente entregues (na ordem, em texto legível
 * sem escapes), pra quem chamou poder logar cada um via logOutboundMessage e manter
 * o histórico da conversa completo.
 */
export async function sendWithRetry(
  tg: TelegramClient,
  chatId: string,
  text: string,
  buttons?: SendMessageInput["buttons"],
  parseMode?: SendMessageInput["parseMode"],
): Promise<string[]> {
  const useMarkdown = parseMode === "MarkdownV2";
  // Escapa ANTES de quebrar, pra cada pedaço já sair <= 4096 no formato de fio.
  const wire = useMarkdown ? toTelegramMarkdownV2(text) : text;
  const chunks = splitIntoTelegramChunks(wire);
  const delivered: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const plainChunk = useMarkdown ? unescapeMdV2(chunk) : chunk;
    const isLast = i === chunks.length - 1;
    let sent = false;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= SEND_MAX_ATTEMPTS; attempt++) {
      try {
        await tg.sendMessage({ chatId, text: chunk, ...(useMarkdown ? { parseMode } : {}), ...(isLast && buttons ? { buttons } : {}) });
        sent = true;
        break;
      } catch (err) {
        lastErr = err;
        if (attempt < SEND_MAX_ATTEMPTS) await sleep(SEND_RETRY_DELAY_MS);
      }
    }
    // Rede de segurança anti-400-de-markdown: se falhou COM parseMode, tenta uma
    // vez em texto plano (asteriscos literais e tudo) antes de desistir.
    if (!sent && useMarkdown) {
      try {
        await tg.sendMessage({ chatId, text: plainChunk, ...(isLast && buttons ? { buttons } : {}) });
        sent = true;
      } catch (err) {
        lastErr = err;
      }
    }
    if (sent) {
      delivered.push(plainChunk);
    } else {
      console.error(
        `[ai-mode-runtime] falha ao entregar mensagem ao Telegram após ${SEND_MAX_ATTEMPTS} tentativas (chatId=${chatId})`,
        lastErr,
      );
      break; // demais pedaços provavelmente falhariam do mesmo jeito; para aqui.
    }
  }
  return delivered;
}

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

  const { logOutboundMessage } = await import("@/services/telegram/funnel-webhook.service");

  if (call.name === "list_plans") {
    const buttons = cfg.plans.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`, value: `plan:${p.id}` }));
    const text = "Aqui estão nossos planos:";
    const sentChunks = await sendWithRetry(tg, chatId, text, buttons, "MarkdownV2");
    for (const chunk of sentChunks) {
      await logOutboundMessage(db, { botId, chatId, kind: "text", contentJson: { text: chunk } });
    }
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
    const text = `Código PIX copia-e-cola:\n${withPix.pixCopyPaste ?? ""}\n\nTotal: ${total}`;
    const sentChunks = await sendWithRetry(tg, chatId, text);
    for (const chunk of sentChunks) {
      await logOutboundMessage(db, { botId, chatId, kind: "text", contentJson: { text: chunk } });
    }
    return JSON.stringify({ saleId: sale.id, totalCents: withPix.totalCents, pixCopyPaste: withPix.pixCopyPaste });
  }

  if (call.name === "list_packs") {
    if (!cfg.packs.enabled) return JSON.stringify({ packs: [] });
    const enabled = cfg.packs.items.filter((p) => p.enabled);
    const buttons = enabled.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`, value: `pack:${p.id}` }));
    const text = "Nossos packs:";
    const sentChunks = await sendWithRetry(tg, chatId, text, buttons, "MarkdownV2");
    for (const chunk of sentChunks) {
      await logOutboundMessage(db, { botId, chatId, kind: "text", contentJson: { text: chunk } });
    }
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
    const text = `Código PIX copia-e-cola:\n${withPix.pixCopyPaste ?? ""}`;
    const sentChunks = await sendWithRetry(tg, chatId, text);
    for (const chunk of sentChunks) {
      await logOutboundMessage(db, { botId, chatId, kind: "text", contentJson: { text: chunk } });
    }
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

  // Infra de saída (token, cliente Telegram, histórico, "typing") ANTES do loop de
  // tentativas. Se algo aqui falhar (blip de rede no sendChatAction, erro de DB no
  // loadHistory), ainda não tentamos a IA de verdade — então NÃO degradamos o
  // contato; apenas caímos pro motor clássico pra este evento. Degradar significa
  // "a IA foi tentada e falhou", não "houve um soluço de infra antes de começar".
  let tg: TelegramClient;
  let history: ChatMessage[];
  let system: string;
  let modelsToTry: string[];
  try {
    const { token } = await getBotDecryptedToken(db, botId);
    tg = telegramFor(token);
    history = await loadHistory(db, botId, ev.chatId);
    // A mensagem recebida ("in") já foi logada por funnel-webhook.service.ts ANTES
    // de despachar pra cá (ver Task 8) e loadHistory já a inclui como último turno
    // "user" — por isso NÃO fazemos push manual dela aqui (senão ela apareceria
    // duplicada no contexto enviado ao modelo). Só logamos "out" (nossa resposta).
    system = buildSystemPrompt(cfg, cfg.aiMode.name, cfg.aiMode.personality);
    modelsToTry = [cfg.aiMode.model, ...(cfg.aiMode.autoRetryEnabled ? pickRetryModels([cfg.aiMode.model], MAX_RETRY_MODELS) : [])];
    await tg.sendChatAction(ev.chatId, "typing");
  } catch {
    await handleFunnelEvent(db, { botId, ev });
    return;
  }

  for (const model of modelsToTry) {
    // `mutatingToolCommitted` é a trava fina de money-safety desta rodada: fica
    // true ASSIM QUE uma tool genuinamente mutante (generate_pix / select_pack) vai
    // rodar — no MESMO ponto do dedup abaixo, ANTES do executeTool. Só ela decide
    // retry-vs-return: se uma venda/PIX REAL pode ter sido comitado, reprocessar
    // com outro modelo re-executaria generate_pix e geraria uma SEGUNDA cobrança —
    // então NUNCA retentamos nesse caso. Se NENHUMA tool rodou, ou só rodaram tools
    // NÃO-mutantes (list_plans/list_packs/send_preview_media/get_ranking — sem
    // venda, sem PIX, nada irreversível), é totalmente seguro retentar com o próximo
    // modelo. O flag antigo `toolExecuted` era largo demais (subia com QUALQUER
    // tool) e travava a conversa em silêncio mesmo quando só uma tool não-mutante
    // tinha rodado — o bug de produção que estamos consertando.
    let mutatingToolCommitted = false;
    // Marca do histórico ANTES desta tentativa: ao retentar (continue) restauramos
    // o histórico pra este ponto, senão o próximo modelo receberia um assistant
    // tool_call órfão (sem o tool result correspondente) e poderia quebrar.
    const historyMark = history.length;
    try {
      const result = await chatCompletion(apiKey, { model, system, messages: history, tools: TOOLS });
      let finalText = result.text;

      if (result.toolCalls.length > 0) {
        history.push({
          role: "assistant",
          content: result.text ?? "",
          toolCalls: result.toolCalls.map((c) => ({ id: c.id, name: c.name, arguments: c.arguments })),
        });
        // Guarda contra o modelo devolver DUAS tool calls mutantes (generate_pix /
        // select_pack) num único response: cada uma cria uma venda/PIX REAL, e não
        // há trava de idempotência a jusante que impeça a segunda de comitar
        // também. Só a PRIMEIRA tool mutante do turno executa de fato; qualquer
        // mutante subsequente no mesmo loop é bloqueada e recebe um erro JSON no
        // lugar (mesmo padrão de erro "esperado" já usado em executeTool, ex.:
        // "plano não encontrado") — o modelo só perde a chance de cobrar 2x, a
        // conversa segue normal.
        const MUTATING_TOOLS = new Set(["generate_pix", "select_pack"]);
        let mutatingToolsExecuted = 0;
        for (const call of result.toolCalls) {
          const isMutating = MUTATING_TOOLS.has(call.name);
          if (isMutating && mutatingToolsExecuted >= 1) {
            history.push({
              role: "tool",
              content: JSON.stringify({ error: "já processei uma compra nesta mensagem — se quiser outra, envie de novo" }),
              toolCallId: call.id,
            });
            continue;
          }
          if (isMutating) {
            // Ponto de compromisso: setamos ANTES do executeTool porque a própria
            // execução entrega efeitos irreversíveis no meio do caminho
            // (generate_pix comita a venda + tg.sendMessage do código PIX, e SÓ
            // ENTÃO logOutboundMessage). Se algo dentro do loop lançar depois disto
            // — inclusive um 500 do Neon no logOutboundMessage pós-venda — o turno
            // já está comprometido e não pode ser reprocessado.
            mutatingToolsExecuted++;
            mutatingToolCommitted = true;
          }
          const toolResult = await executeTool(db, { funnel, cfg, botId, chatId: ev.chatId, contactId: contact.id, tg }, call);
          history.push({ role: "tool", content: toolResult, toolCallId: call.id });
        }

        try {
          const followUp = await chatCompletion(apiKey, { model, system, messages: history, tools: TOOLS });
          finalText = followUp.text;
        } catch {
          // Follow-up falhou APÓS as tools rodarem. Se uma tool MUTANTE já comitou,
          // reprocessar geraria PIX duplicado — parada segura (return). Se só tools
          // não-mutantes rodaram, nada irreversível aconteceu: seguro retentar.
          if (mutatingToolCommitted) return;
          history.length = historyMark;
          continue;
        }
      }

      if (finalText) {
        const sentChunks = await sendWithRetry(tg, ev.chatId, finalText, undefined, "MarkdownV2");
        const { logOutboundMessage } = await import("@/services/telegram/funnel-webhook.service");
        for (const chunk of sentChunks) {
          await logOutboundMessage(db, { botId, chatId: ev.chatId, kind: "text", contentJson: { text: chunk } });
        }
        return;
      }

      // finalText vazio/em branco. Se nenhuma tool MUTANTE comitou nesta tentativa
      // (nenhuma tool rodou, OU só rodaram tools não-mutantes), nada irreversível
      // aconteceu — é seguro tratar como falha do modelo e tentar o próximo da
      // lista. Isso evita o silêncio total pro usuário quando um modelo (comum em
      // free-tier sob carga) devolve 200 com texto vazio, com ou sem tool
      // não-mutante antes. Restaura o histórico pra não deixar tool_call órfão.
      if (!mutatingToolCommitted) {
        console.error(`[ai-mode-runtime] modelo ${model} devolveu resposta vazia sem tool mutante (chatId=${ev.chatId}) — tentando próximo modelo`);
        history.length = historyMark;
        continue; // tenta o próximo modelo da lista
      }

      // Tool mutante já executada e entregou seus próprios efeitos (ex.: PIX) direto
      // ao cliente via sendWithRetry/logOutboundMessage dentro de executeTool — o
      // usuário NÃO fica em silêncio total aqui, só sem a mensagem de fechamento do
      // modelo. Não é seguro reprocessar (risco de cobrança duplicada), então apenas
      // retornamos, registrando a ocorrência para observabilidade.
      console.error(`[ai-mode-runtime] modelo ${model} devolveu follow-up vazio após tool mutante já executada (chatId=${ev.chatId})`);
      return;
    } catch {
      // Se uma tool MUTANTE já comitou (flag setado antes do executeTool), a falha
      // aconteceu DURANTE ou APÓS a venda/PIX — efeitos irreversíveis já podem ter
      // sido entregues. Parada segura: retornar, nunca reprocessar (evita PIX
      // duplicado). Se a falha ocorreu antes de qualquer tool mutante (chamada
      // inicial do modelo, OU durante uma tool não-mutante), nada irreversível
      // aconteceu — é seguro tentar o próximo modelo. Restaura o histórico primeiro.
      if (mutatingToolCommitted) return;
      history.length = historyMark;
      continue; // tenta o próximo modelo da lista — nenhum erro sobe pro webhook
    }
  }

  // Todas as tentativas falharam: degrada o contato e processa esta mensagem pelo motor clássico.
  await markDegraded(db, contact.id);
  await handleFunnelEvent(db, { botId, ev });
}
