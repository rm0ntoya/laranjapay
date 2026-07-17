// src/services/funnels/ai-mode-runtime.service.ts
//
// Motor de conversa do "Modo IA": recebe eventos do webhook do Telegram e,
// em vez de seguir o fluxo determinístico do funil clássico, conversa com o
// cliente via LLM (OpenRouter).
//
// CONTRATO POR TURNO (migração de native tool-calling -> JSON fixo):
//   O modelo NÃO usa mais o protocolo nativo `tools`/`tool_calls` (instável em
//   modelos free/baratos). Em vez disso, ele SEMPRE responde com UM objeto JSON
//   por turno: { reply: string, tool: <nome>|null, intendsToChargeNow: boolean,
//   args: {} }. `intendsToChargeNow` é a auto-declaração do modelo de que ESTE
//   reply está avisando o cliente que um PIX está sendo cobrado agora — validada
//   estruturalmente contra a `tool` de fato chamada (ver o guard no loop). O NOSSO
//   código parseia, valida com Zod (AiTurnSchema) e despacha. As tools que geram
//   venda/PIX recebem SOMENTE identificadores do modelo (planId/packId/
//   includeOrderBump) e recalculam o valor real a partir da config server-side
//   do funil — o texto ou qualquer número que o modelo mencione NUNCA influencia
//   o valor cobrado.
//
//   Se o JSON vier inválido/malformado (não parseia, shape errado, tool fora do
//   enum), retentamos o MESMO modelo até JSON_MAX_ATTEMPTS tentativas antes de
//   considerar o modelo falho e trocar pelo próximo de modelsToTry.
//
// Resiliência (instrução do usuário: "nunca deixe erro sem tratamento"):
//   - cada modelo da lista de tentativas é executado dentro de try/catch
//     individual; qualquer erro (OpenRouterError, bug no executeTool, erro de
//     DB) apenas pula pro próximo modelo, nunca sobe pro webhook;
//   - se TODOS os modelos falharem, o contato é marcado como degradado
//     (ai_degraded_at) e o evento é reprocessado pelo motor clássico
//     (handleFunnelEvent) — o cliente sempre recebe ALGUMA resposta.
import { eq, and, desc } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import type { NormalizedEvent, TelegramClient, SendMessageInput } from "@/lib/telegram/types";
import { telegramContacts, messageLogs, type Funnel } from "@/db/schema";
import { getActiveFunnelForBot } from "./funnel-runtime.service";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";
import type { ChatMessage } from "@/lib/openrouter/client";
import type { SaleItem } from "@/domain/funnel/config-types";

const HISTORY_LIMIT = 20;
const MAX_RETRY_MODELS = 2;
// Reset de conversa por inatividade (instrução do usuário: "se passar mais de 5min
// sem o cliente mandar mensagem, reseta o chat, começa a conversa do 0"). NÃO
// apaga nada do banco — só corta o histórico enviado ao modelo no último silêncio
// de 5+ minutos, pra o modelo ver apenas a "sessão" atual da conversa. message_logs
// continua completo pra auditoria (ver loadHistory).
const SESSION_RESET_MS = 5 * 60_000;
// Tentativas para obter JSON VÁLIDO do MESMO modelo antes de considerá-lo falho e
// trocar pelo próximo de modelsToTry. 5 tentativas TOTAIS (1 inicial + 4 retries)
// — ver nota de interpretação no relatório. Só conta falha de validade do JSON
// (parse/shape/enum) ou falha de chamada; NUNCA conta uma falha pós-commit de
// tool mutante (essa nunca retenta — money-safety).
const JSON_MAX_ATTEMPTS = 5;

// --- Contrato JSON por turno (substitui o native tool-calling) ---
//
// O modelo SEMPRE responde com este shape. `tool` é um dos 6 nomes válidos ou
// null; `args` traz só os identificadores que aquela tool precisa. A validação
// do enum já rejeita nomes de tool desconhecidos/garbled — o que naturalmente faz
// um "tool inexistente" consumir uma das JSON_MAX_ATTEMPTS, sem tratamento
// especial (o parse simplesmente lança).
const AI_TOOL_NAMES = ["list_plans", "generate_pix", "list_packs", "select_pack", "send_preview_media", "get_ranking"] as const;
// `intendsToChargeNow` é um campo ESTRUTURAL, auto-reportado pelo modelo a cada
// turno: true SOMENTE quando o reply está dizendo ao cliente que um PIX/pagamento
// está sendo gerado/processado AGORA, neste mesmo turno. Isso substitui a antiga
// heurística de palavra-chave (claimsPixWithoutToolCall): em vez de tentar INFERIR
// a intenção a partir do texto livre do reply (jogo de gato-e-rato — nenhuma lista
// de palavras pega todo fraseado), o modelo declara a intenção como um booleano
// tipado, e nós validamos ESTRUTURALMENTE que ela é coerente com a `tool` de fato
// chamada. Obrigatório (não optional) de propósito: o modelo é forçado a sempre
// decidir isso explicitamente, e a ausência do campo derruba o parse (retenta).
const AiTurnSchema = z.object({
  reply: z.string(),
  tool: z.enum(AI_TOOL_NAMES).nullable(),
  intendsToChargeNow: z.boolean(),
  args: z.record(z.string(), z.unknown()).default({}),
});
type AiTool = (typeof AI_TOOL_NAMES)[number];

// Tools que entregam efeitos IRREVERSÍVEIS (venda + PIX real). Assim que uma
// dessas vai rodar, o turno é "comprometido" e NUNCA pode ser reprocessado por
// outro modelo (risco de cobrança dupla). Estruturalmente o schema só permite UMA
// tool por turno, então não existe mais o antigo dedup de "duas tools mutantes no
// mesmo response".
const MUTATING_TOOLS = new Set<AiTool>(["generate_pix", "select_pack"]);

// --- Guarda de palavra-chave (Layer 1: cinto + suspensório) ---
//
// O campo estrutural `intendsToChargeNow` depende do modelo se auto-reportar com
// honestidade. Modelos free/fracos MENTEM: já foram observados em produção dizendo
// "seu PIX já está sendo processado" / "aí está seu PIX, amor!" COM
// intendsToChargeNow:false E tool:null — mentindo nos DOIS campos ao mesmo tempo,
// deixando o cliente esperando um PIX que nunca sai. Então, ALÉM da checagem
// estrutural, reintroduzimos uma checagem baseada no TEXTO do reply, agora com uma
// rede bem mais larga: se o reply menciona "pix" JUNTO com qualquer verbo/expressão
// de "estou gerando/processando/enviando o pagamento agora", tratamos como uma
// promessa de PIX — independente do que o booleano diga. A string é normalizada
// (remove acentos, lowercase) pra "está"/"esta", "aí"/"ai" etc. caírem no mesmo
// termo. Exige a palavra "pix" de propósito: descrições de plano que citam preço
// ("Temos o Plano 001 por R$ 50,00") são conversa de venda normal e NÃO podem
// disparar o guard.
const PIX_CLAIM_TERMS = [
  "gerar", "gerando", "gerado", "gerada",
  "processando", "processado", "processada",
  "aguarde", "aguarda",
  "enviando", "enviado", "enviada",
  "ai esta", "esta sendo", "ja vou",
  // "confirma"/"rapidinho" ficaram FORA de propósito: são palavras comuns de venda
  // ("você confirma o pagamento via pix?") e disparavam falso positivo — que no funil
  // de plano único poderia escalar até o resgate determinístico gerar um PIX que o
  // cliente nunca pediu. Só termos que afirmam geração/envio EM ANDAMENTO entram aqui.
];
/** Normaliza pra matching tolerante a acento: "está" -> "esta", "aí" -> "ai". */
function normalizeForMatch(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
/**
 * true quando o reply está afirmando ao cliente que um PIX/pagamento está sendo
 * gerado/processado/enviado AGORA. Exige a palavra "pix" presente E pelo menos um
 * termo de PIX_CLAIM_TERMS. Independe de intendsToChargeNow (o modelo pode mentir
 * nele). Ver o guard no loop de tentativas.
 */
export function replyClaimsPix(reply: string): boolean {
  const norm = normalizeForMatch(reply);
  if (!norm.includes("pix")) return false;
  return PIX_CLAIM_TERMS.some((t) => norm.includes(t));
}

// --- Callbacks determinísticos do motor clássico ---
//
// O webhook despacha TODOS os eventos de funis com aiModeEnabled pra cá, inclusive
// callback_query (cliques de botão). Um clique de botão é uma intenção
// determinística e inequívoca ("quero ESTE plano/pack") — mandá-lo pro LLM (que
// pode mentir/travar) seria jogar fora a única rota 100% confiável de pagamento
// que temos. Então, callbacks cujo callbackData casa com uma ação conhecida do
// motor clássico são delegados DIRETO ao handleFunnelEvent (geração de PIX real,
// fluxo de order-bump real), sem envolver o LLM. Isso garante que todo botão que o
// sistema mostrar seja um caminho determinístico até o pagamento.
const CLASSIC_CALLBACK_EXACT = new Set(["show_plans", "show_packs", "show_ranking"]);
const CLASSIC_CALLBACK_PREFIXES = [
  "plan:", "pack:", "bump_yes:", "bump_no:", "check:",
  "upsell_accept:", "upsell_refuse:", "downsell_accept:", "downsell_refuse:", "renew:",
];
function isClassicCallback(data: string): boolean {
  return CLASSIC_CALLBACK_EXACT.has(data) || CLASSIC_CALLBACK_PREFIXES.some((p) => data.startsWith(p));
}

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

function buildSystemPrompt(funnelConfig: ReturnType<typeof normalizeFunnelConfig>, aiName: string, personality: string): string {
  const cfg = funnelConfig;
  const planos = cfg.plans
    .map((p) => `- ${p.name} (id: ${p.id}): R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")} (${p.duration})`)
    .join("\n") || "(nenhum plano configurado ainda)";
  const bump = cfg.orderBump.initial.enabled
    ? `Order bump ativo: ofereça "${cfg.orderBump.initial.name}" (R$ ${(cfg.orderBump.initial.priceCents / 100).toFixed(2).replace(".", ",")}) logo depois que o cliente escolher um plano, antes de gerar o PIX. Se ele aceitar, passe "includeOrderBump": true no generate_pix.`
    : "Sem order bump configurado.";
  const packs = cfg.packs.enabled
    ? cfg.packs.items.filter((p) => p.enabled).map((p) => `- ${p.name} (id: ${p.id}): R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`).join("\n")
    : "(packs desativados)";

  return [
    `Você se chama ${aiName || "a assistente"}.`,
    personality ? `Personalidade: ${personality}` : "",
    "Você vende planos por conversa natural no Telegram.",

    // --- Formato de resposta obrigatório ---
    [
      "FORMATO DE RESPOSTA (OBRIGATÓRIO): responda SEMPRE e APENAS com UM objeto JSON válido, sem nenhum texto fora dele, exatamente neste shape:",
      '{ "reply": "texto pro cliente", "tool": null, "intendsToChargeNow": false, "args": {} }',
      "Regras do JSON:",
      '- "reply": o que você quer DIZER ao cliente agora (string em português natural). Pode ser "" (vazio) se você só vai executar uma tool e ela mesma já manda a mensagem (ex.: o código PIX).',
      '- "tool": exatamente um destes nomes, ou null se nenhuma ação for necessária neste turno: "list_plans", "generate_pix", "list_packs", "select_pack", "send_preview_media", "get_ranking".',
      '- "intendsToChargeNow" (booleano OBRIGATÓRIO, sempre presente): coloque true SOMENTE quando, NESTE MESMO turno, você está de fato invocando "generate_pix" ou "select_pack" para cobrar o cliente agora — ou seja, seu reply está avisando que um PIX/pagamento está sendo gerado/processado neste instante. Em TODOS os outros casos (conversando, respondendo dúvidas, mostrando planos/packs, enviando prévias, ranking, etc.) coloque false. ATENÇÃO: se você colocar true SEM chamar "generate_pix"/"select_pack", a mensagem será REJEITADA e re-tentada — então NUNCA diga ao cliente que uma cobrança está acontecendo sem realmente invocar uma dessas duas tools neste turno.',
      '- "args": objeto com os parâmetros daquela tool (veja abaixo). Use {} quando a tool não pede nada.',
      "NUNCA responda mais de uma tool por vez. NUNCA escreva nada fora do objeto JSON.",
    ].join("\n"),

    // --- Catálogo de tools e seus args ---
    [
      "TOOLS disponíveis e seus args:",
      '- list_plans — mostra os planos em botões. args: {}',
      '- generate_pix — gera a cobrança PIX de um plano. args: { "planId": "<id do plano>", "includeOrderBump": true|false }. A tool recalcula e envia o valor/código real; NÃO escreva o código PIX você mesmo.',
      '- list_packs — mostra os packs (produtos avulsos) em botões. args: {}',
      '- select_pack — gera a cobrança PIX de um pack. args: { "packId": "<id do pack>" }',
      '- send_preview_media — envia as prévias de mídia de um plano. args: { "planId": "<id do plano>" }',
      '- get_ranking — mostra o ranking de top assinantes. args: {}',
    ].join("\n"),

    // --- Segurança de dinheiro ---
    "NUNCA diga que gerou um PIX sem usar a tool generate_pix (ou select_pack). NUNCA invente ou calcule preço você mesmo — os valores abaixo são os únicos válidos, e a tool sempre recalcula o valor real por segurança. Use exatamente os ids listados abaixo em planId/packId.",

    `Planos disponíveis:\n${planos}`,
    bump,
    `Packs (produtos avulsos):\n${packs}`,

    // --- Exemplos concretos ---
    [
      "Exemplos:",
      'Cliente pergunta os planos -> { "reply": "Claro! Olha nossas opções:", "tool": "list_plans", "intendsToChargeNow": false, "args": {} }',
      'Cliente escolhe o plano de id p1 -> { "reply": "Boa escolha! Já vou gerar seu PIX 😊", "tool": "generate_pix", "intendsToChargeNow": true, "args": { "planId": "p1", "includeOrderBump": false } }',
      'Cliente só está conversando -> { "reply": "Oi! Como posso te ajudar hoje?", "tool": null, "intendsToChargeNow": false, "args": {} }',
    ].join("\n"),

    // --- Exemplo de contraste (o erro mais comum e mais grave) ---
    [
      "REGRA DE OURO — leia com atenção, este é o erro mais grave que você pode cometer:",
      "Se o seu reply diz ao cliente que o PIX está sendo gerado/processado/enviado, ou que \"aí está seu PIX\", você é OBRIGADO a chamar a tool generate_pix (ou select_pack) NESTE MESMO turno. Prometer o PIX no texto SEM chamar a tool deixa o cliente esperando para sempre um PIX que nunca chega — é falha grave.",
      'ERRADO — NUNCA faça isso: { "reply": "Aí está seu PIX, amor! 😏", "tool": null, "intendsToChargeNow": false, "args": {} }',
      'ERRADO — NUNCA faça isso: { "reply": "Seu PIX já está sendo processado, aguarde!", "tool": null, "intendsToChargeNow": false, "args": {} }',
      'CERTO — sempre assim quando for entregar o PIX: { "reply": "Aí está seu PIX, amor! 😏", "tool": "generate_pix", "intendsToChargeNow": true, "args": { "planId": "<id do plano escolhido>", "includeOrderBump": false } }',
      "Se você ainda não sabe qual plano o cliente quer, NÃO diga que o PIX está saindo — em vez disso mostre os planos (list_plans) e pergunte qual ele quer.",
    ].join("\n"),
  ].filter(Boolean).join("\n\n");
}

export async function loadHistory(db: DB, botId: string, chatId: string): Promise<ChatMessage[]> {
  const rows = await db
    .select()
    .from(messageLogs)
    .where(and(eq(messageLogs.botId, botId), eq(messageLogs.chatId, chatId)))
    .orderBy(desc(messageLogs.createdAt))
    .limit(HISTORY_LIMIT);

  // Reset por inatividade: `rows` vem do mais novo pro mais antigo. Percorremos
  // nessa ordem e paramos de incluir assim que aparecer um silêncio de MAIS de 5
  // minutos entre duas mensagens consecutivas — o modelo passa a ver só a "sessão"
  // de conversa atual (do último silêncio até agora), como se a conversa começasse
  // do zero. A mensagem recebida agora já foi logada pelo webhook antes de despachar,
  // então é sempre a mais recente e nunca é cortada.
  const kept: typeof rows = [];
  for (let i = 0; i < rows.length; i++) {
    if (i > 0) {
      const gapMs = new Date(rows[i - 1].createdAt).getTime() - new Date(rows[i].createdAt).getTime();
      if (gapMs > SESSION_RESET_MS) break;
    }
    kept.push(rows[i]);
  }

  return kept.reverse().map((r) => {
    const content = r.contentJson as { text?: string };
    return { role: r.direction === "in" ? "user" : "assistant", content: content.text ?? "" } as ChatMessage;
  });
}

async function executeTool(
  db: DB,
  ctx: { funnel: Funnel; cfg: ReturnType<typeof normalizeFunnelConfig>; botId: string; chatId: string; contactId: string; tg: TelegramClient },
  tool: AiTool,
  args: Record<string, unknown>,
): Promise<string> {
  const { funnel, cfg, botId, chatId, contactId, tg } = ctx;

  const { logOutboundMessage } = await import("@/services/telegram/funnel-webhook.service");

  if (tool === "list_plans") {
    const buttons = cfg.plans.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`, value: `plan:${p.id}` }));
    const text = "Aqui estão nossos planos:";
    const sentChunks = await sendWithRetry(tg, chatId, text, buttons, "MarkdownV2");
    for (const chunk of sentChunks) {
      await logOutboundMessage(db, { botId, chatId, kind: "text", contentJson: { text: chunk } });
    }
    return JSON.stringify({ plans: cfg.plans.map((p) => ({ id: p.id, name: p.name, priceCents: p.priceCents })) });
  }

  if (tool === "generate_pix") {
    const planId = String(args.planId ?? "");
    const includeOrderBump = !!args.includeOrderBump;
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

  if (tool === "list_packs") {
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

  if (tool === "select_pack") {
    const packId = String(args.packId ?? "");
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

  if (tool === "send_preview_media") {
    const planId = String(args.planId ?? "");
    const plan = cfg.plans.find((p) => p.id === planId);
    const media = plan?.customOrderBump?.media ?? [];
    if (media.length > 0) {
      const { sendMediaAssets } = await import("@/lib/telegram/send-media");
      await sendMediaAssets(tg, chatId, media);
    }
    return JSON.stringify({ sent: media.length });
  }

  if (tool === "get_ranking") {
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

  // Rota determinística ANTES de qualquer coisa: se o evento é um clique de botão
  // cujo callbackData é uma ação conhecida do motor clássico, entrega direto pro
  // handleFunnelEvent (PIX real, order-bump real) SEM tocar no LLM. Todo botão que
  // o sistema mostra vira, assim, um caminho garantido até o pagamento — sem
  // depender da confiabilidade do modelo. Esta é a rede de segurança mais forte:
  // mesmo com o modelo 100% quebrado, o cliente que clica num plano recebe o PIX.
  if (ev.kind === "callback_query" && isClassicCallback(ev.callbackData ?? "")) {
    const { handleFunnelEvent } = await import("./funnel-runtime.service");
    await handleFunnelEvent(db, { botId, ev });
    return;
  }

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

  // Contador (escopo da função) de turnos rejeitados pelo guard de PIX (Layer 1):
  // o modelo prometeu PIX (no booleano OU no texto do reply) sem chamar a tool
  // mutante. Usado só para observabilidade no log do resgate determinístico (Layer
  // 2). O gatilho do resgate é a rejeição do guard NA ÚLTIMA tentativa do modelo.
  let pixClaimRejections = 0;

  for (const model of modelsToTry) {
    // Uma tentativa deste modelo produziu JSON VÁLIDO? Enquanto false, o modelo
    // ainda não "respondeu de verdade" — cada falha de validade (parse/shape/enum)
    // ou de chamada consome uma das JSON_MAX_ATTEMPTS e retenta o MESMO modelo.
    let handled = false;

    for (let attempt = 1; attempt <= JSON_MAX_ATTEMPTS; attempt++) {
      // Marca do histórico ANTES desta tentativa: como só empurramos o
      // `{role:"assistant", content: reply}` DEPOIS de um turno bem-sucedido, o
      // histórico normalmente não muda entre tentativas — mas restauramos por
      // segurança caso um push parcial aconteça no futuro.
      const historyMark = history.length;

      // 1) Obter e VALIDAR o JSON do turno. Qualquer falha aqui (chatCompletion
      //    lançando OpenRouterError, JSON.parse quebrando, ou o schema rejeitando
      //    shape/enum) é uma falha de "obter JSON válido": consome a tentativa e,
      //    se ainda houver tentativas, retenta o MESMO modelo. Nada irreversível
      //    aconteceu ainda (nenhuma tool rodou), então é sempre seguro retentar.
      let parsed: z.infer<typeof AiTurnSchema>;
      try {
        const result = await chatCompletion(apiKey, {
          model,
          system,
          messages: history,
          tools: [],
          responseFormat: { type: "json_object" },
        });
        parsed = AiTurnSchema.parse(JSON.parse(result.text));
      } catch {
        history.length = historyMark;
        continue; // JSON inválido / falha de chamada: retenta o mesmo modelo
      }

      // Turno degenerado: reply em branco E nenhuma tool = o modelo "respondeu"
      // sem dizer nem fazer nada (comum em free-tier sob carga). Isso deixaria o
      // cliente em silêncio total — o bug de produção que rounds anteriores
      // consertaram. É money-safe (tool null => nada irreversível), então tratamos
      // como falha de tentativa: retenta o mesmo modelo e, esgotado, cai pro próximo.
      if (parsed.tool === null && !parsed.reply.trim()) {
        history.length = historyMark;
        console.error(`[ai-mode-runtime] modelo ${model} devolveu turno vazio (reply em branco, sem tool) (chatId=${ev.chatId})`);
        continue;
      }

      // Turno incoerente (cinto + suspensório: checagem ESTRUTURAL **e** de texto): o
      // modelo prometeu um PIX que não vai sair. Duas fontes independentes disparam:
      //   (a) `intendsToChargeNow: true` (auto-report estrutural), OU
      //   (b) `replyClaimsPix(reply)` — o TEXTO do reply afirma que o PIX está sendo
      //       gerado/processado/enviado (pega o caso em que o modelo mente no booleano
      //       E no texto ao mesmo tempo, como observado em produção).
      // ...enquanto a `tool` chamada NÃO é mutante (generate_pix/select_pack). Isso é
      // o bug de produção: o cliente ouve "seu PIX já está sendo processado" mas
      // nenhuma venda foi comitada e nenhum PIX real vai sair — conversa travada.
      // Nada irreversível aconteceu, então é money-safe tratar como JSON inválido:
      // descarta o turno (NÃO envia o reply mentiroso, NÃO executa tool) e consome
      // uma tentativa do MESMO modelo. O caso REVERSO (booleano false + tool mutante)
      // NÃO é invalidado: a própria mensagem da tool (o código PIX real) informa o
      // cliente, então é inofensivo.
      const toolIsPixTool = parsed.tool === "generate_pix" || parsed.tool === "select_pack";
      if ((parsed.intendsToChargeNow || replyClaimsPix(parsed.reply)) && !toolIsPixTool) {
        history.length = historyMark;
        pixClaimRejections++;
        console.error(`[ai-mode-runtime] modelo ${model} prometeu PIX sem chamar tool mutante (intendsToChargeNow=${parsed.intendsToChargeNow}, replyClaimsPix=${replyClaimsPix(parsed.reply)}, tool=${parsed.tool ?? "null"}) (chatId=${ev.chatId})`);

        // Layer 2 — resgate determinístico: se ESTA foi a ÚLTIMA tentativa do modelo
        // e ela ainda é uma promessa-de-PIX-sem-tool, o retry esgotou justamente por
        // esse motivo. Cair pro próximo modelo (ou pro motor clássico, que para uma
        // mensagem de texto não faz nada) deixaria o cliente em silêncio. Em vez
        // disso, entregamos um PIX de verdade por um caminho determinístico.
        if (attempt === JSON_MAX_ATTEMPTS) {
          if (cfg.plans.length === 1) {
            // Plano único => sem ambiguidade de "qual plano". Preço vem 100% da
            // config server-side (criarCarrinho/gerarPix), o cliente foi prometido um
            // PIX repetidas vezes — entregar o PIX real é estritamente melhor que
            // silêncio. Commit-before-side-effect: retornamos incondicionalmente após
            // a tool (sucesso OU erro), então nenhum caminho pós-tool pode reprocessar
            // e gerar cobrança dupla — mesma garantia do mutatingToolCommitted.
            console.error(
              `[ai-mode-runtime] resgate determinístico: modelo prometeu PIX sem chamar a tool, gerando PIX do único plano configurado (chatId=${ev.chatId}, model=${model}, planId=${cfg.plans[0].id}, pixClaimRejections=${pixClaimRejections})`,
            );
            try {
              await executeTool(
                db,
                { funnel, cfg, botId, chatId: ev.chatId, contactId: contact.id, tg },
                "generate_pix",
                { planId: cfg.plans[0].id, includeOrderBump: false },
              );
            } catch (err) {
              console.error(`[ai-mode-runtime] resgate determinístico falhou ao gerar PIX (chatId=${ev.chatId})`, err);
            }
            return;
          }
          // Múltiplos planos => ambíguo qual o cliente quer. Adivinhar seria risco
          // real de cobrar o plano errado. Em vez disso, mandamos os botões de seleção
          // de plano (mesmo formato do motor clássico: value `plan:<id>`); o clique
          // roteia pro handleFunnelEvent (delegação de callback no topo) e gera o PIX
          // determinístico do plano escolhido.
          console.error(
            `[ai-mode-runtime] resgate determinístico: modelo prometeu PIX sem tool e há ${cfg.plans.length} planos — enviando botões de seleção (chatId=${ev.chatId}, model=${model}, pixClaimRejections=${pixClaimRejections})`,
          );
          try {
            const buttons = cfg.plans.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`, value: `plan:${p.id}` }));
            const sentChunks = await sendWithRetry(tg, ev.chatId, "Escolha o plano pra eu gerar seu PIX:", buttons, "MarkdownV2");
            const { logOutboundMessage } = await import("@/services/telegram/funnel-webhook.service");
            for (const chunk of sentChunks) {
              await logOutboundMessage(db, { botId, chatId: ev.chatId, kind: "text", contentJson: { text: chunk } });
            }
          } catch (err) {
            console.error(`[ai-mode-runtime] resgate determinístico (múltiplos planos) falhou ao enviar botões (chatId=${ev.chatId})`, err);
          }
          return;
        }
        continue;
      }

      // 2) JSON válido obtido. A partir daqui NÃO retentamos o mesmo modelo (isso
      //    re-chamaria chatCompletion e poderia re-executar uma tool mutante). Só
      //    resta despachar. `mutatingToolCommitted` é a trava fina de money-safety:
      //    fica true no INSTANTE em que decidimos executar uma tool mutante
      //    (generate_pix/select_pack), ANTES do executeTool — commit-before-side-
      //    effect. Uma vez true, qualquer falha subsequente (ex.: entrega do reply
      //    falhando, 500 do Neon no log pós-venda) NUNCA pode disparar retry/troca
      //    de modelo, senão geraria uma SEGUNDA cobrança. Este é o invariante mais
      //    importante do arquivo.
      let mutatingToolCommitted = false;
      const isMutating = parsed.tool !== null && MUTATING_TOOLS.has(parsed.tool);
      try {
        // Envia o texto do modelo ANTES da tool (enquadramento natural "aqui vai"
        // antes da mensagem autoritativa da tool, ex.: o código PIX real). Se o
        // reply for vazio/em branco, não manda mensagem nenhuma — só a mensagem da
        // própria tool (se houver) sai.
        if (parsed.reply.trim()) {
          const sentChunks = await sendWithRetry(tg, ev.chatId, parsed.reply, undefined, "MarkdownV2");
          const { logOutboundMessage } = await import("@/services/telegram/funnel-webhook.service");
          for (const chunk of sentChunks) {
            await logOutboundMessage(db, { botId, chatId: ev.chatId, kind: "text", contentJson: { text: chunk } });
          }
        }

        if (parsed.tool !== null) {
          // Ponto de compromisso: setar ANTES do executeTool. generate_pix comita a
          // venda + envia o código PIX + só então logOutboundMessage; se algo depois
          // deste ponto lançar, o turno já está comprometido e não pode reprocessar.
          if (isMutating) mutatingToolCommitted = true;
          await executeTool(db, { funnel, cfg, botId, chatId: ev.chatId, contactId: contact.id, tg }, parsed.tool, parsed.args);
        }

        // Turno bem-sucedido: registra o texto do modelo no histórico (sem mais o
        // protocolo nativo tool_calls / role:"tool").
        history.push({ role: "assistant", content: parsed.reply });
        handled = true;
      } catch {
        // Falha DEPOIS de já termos JSON válido. Se uma tool mutante já comitou,
        // efeitos irreversíveis (venda/PIX) podem ter sido entregues — parada
        // segura: retornar, nunca reprocessar. Se nada mutante comitou (reply
        // falhou, ou tool não-mutante quebrou), nada irreversível aconteceu: é
        // seguro cair pro próximo modelo da lista.
        if (mutatingToolCommitted) return;
        history.length = historyMark;
        console.error(`[ai-mode-runtime] modelo ${model} falhou ao entregar turno (tool não-mutante/reply) (chatId=${ev.chatId}) — tentando próximo modelo`);
      }

      break; // JSON válido já foi obtido nesta tentativa; sai do loop de tentativas.
    }

    if (handled) return;
    // Este modelo esgotou as JSON_MAX_ATTEMPTS sem JSON válido, OU obteve JSON
    // válido mas falhou na entrega de forma não-mutante (seguro) — tenta o próximo
    // modelo de modelsToTry. Nenhum erro sobe pro webhook.
  }

  // Todas as tentativas falharam: degrada o contato e processa esta mensagem pelo motor clássico.
  await markDegraded(db, contact.id);
  await handleFunnelEvent(db, { botId, ev });
}
