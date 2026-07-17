/** Catálogo COMPLETO e AO VIVO da OpenRouter (endpoint público, sem chave):
 *  GET https://openrouter.ai/api/v1/models — usado pelo seletor de modelo (ModelPicker)
 *  pra deixar o usuário escolher QUALQUER modelo/família, não só uma lista curada.
 *  Não confundir com src/lib/openrouter/model-catalog.ts (FREE_RETRY_MODELS), que é
 *  a lista pequena e curada usada pelo motor de conversa pra auto-retry — assuntos
 *  separados, este arquivo não deve influenciar aquele. */

export type OpenRouterModel = {
  id: string;
  name: string;
  promptPrice: number; // USD por token
  completionPrice: number; // USD por token
  avgPrice: number; // (prompt + completion) / 2, usado só pra ordenar
  free: boolean; // prompt e completion ambos 0
  contextLength: number | null;
  supportsTools: boolean;
};

export type OpenRouterAuthor = {
  slug: string;
  displayName: string;
  hasFree: boolean;
  models: OpenRouterModel[];
};

const MODELS_ENDPOINT = "https://openrouter.ai/api/v1/models";
const CACHE_TTL_MS = 5 * 60_000;

let cache: { authors: OpenRouterAuthor[]; expiresAt: number } | null = null;

/** Nomes de exibição pra prefixos de slug comuns — o resto cai no fallback
 *  de capitalização simples (some-vendor -> Some Vendor). */
const DISPLAY_NAME_MAP: Record<string, string> = {
  openai: "OpenAI",
  deepseek: "DeepSeek",
  google: "Google",
  qwen: "Qwen",
  anthropic: "Anthropic",
  "meta-llama": "Meta",
  "z-ai": "Z-AI",
  mistralai: "Mistral",
  "x-ai": "xAI",
  tencent: "Tencent",
  microsoft: "Microsoft",
  amazon: "Amazon",
  cohere: "Cohere",
  perplexity: "Perplexity",
  nvidia: "NVIDIA",
  moonshotai: "Moonshot AI",
  "01-ai": "01.AI",
  nousresearch: "Nous Research",
  liquid: "Liquid AI",
  ai21: "AI21",
  inflection: "Inflection",
  sao10k: "Sao10K",
};

function displayNameFor(slug: string): string {
  const known = DISPLAY_NAME_MAP[slug];
  if (known) return known;
  return slug
    .split("-")
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ");
}

type RawModel = {
  id: string;
  name?: string;
  pricing?: { prompt?: string; completion?: string };
  context_length?: number;
  supported_parameters?: string[];
};

function parsePrice(v: string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function groupByAuthor(raw: RawModel[]): OpenRouterAuthor[] {
  const bySlug = new Map<string, OpenRouterModel[]>();

  for (const m of raw) {
    const slash = m.id.indexOf("/");
    if (slash <= 0) continue; // sem prefixo de autor, ignora
    const authorSlug = m.id.slice(0, slash);
    const promptPrice = parsePrice(m.pricing?.prompt);
    const completionPrice = parsePrice(m.pricing?.completion);
    const model: OpenRouterModel = {
      id: m.id,
      name: m.name ?? m.id,
      promptPrice,
      completionPrice,
      avgPrice: (promptPrice + completionPrice) / 2,
      free: promptPrice === 0 && completionPrice === 0,
      contextLength: typeof m.context_length === "number" ? m.context_length : null,
      supportsTools: Array.isArray(m.supported_parameters) && m.supported_parameters.includes("tools"),
    };
    const list = bySlug.get(authorSlug);
    if (list) list.push(model);
    else bySlug.set(authorSlug, [model]);
  }

  const authors: OpenRouterAuthor[] = [];
  for (const [slug, models] of bySlug) {
    models.sort((a, b) => a.avgPrice - b.avgPrice);
    authors.push({
      slug,
      displayName: displayNameFor(slug),
      hasFree: models.some((m) => m.free),
      models,
    });
  }
  authors.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return authors;
}

/** Busca e agrupa o catálogo completo, com cache em memória de 5min pra não
 *  martelar o endpoint público da OpenRouter a cada carregamento de página. */
export async function fetchOpenRouterCatalog(): Promise<OpenRouterAuthor[]> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.authors;

  const res = await fetch(MODELS_ENDPOINT);
  if (!res.ok) throw new Error(`OpenRouter models endpoint respondeu ${res.status}`);
  const json = (await res.json()) as { data?: RawModel[] };
  const authors = groupByAuthor(Array.isArray(json.data) ? json.data : []);

  cache = { authors, expiresAt: now + CACHE_TTL_MS };
  return authors;
}

/** Exportado só pra teste poder resetar o cache entre casos sem esperar o TTL. */
export function invalidateOpenRouterCatalogCache(): void {
  cache = null;
}
