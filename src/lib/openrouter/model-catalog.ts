/** Curada manualmente — só modelos grátis com tool-calling confiável em benchmarks
 *  agentic reais (não apenas declarar suporte a `tools` no catálogo). Usada como
 *  pool de auto-retry quando o modelo escolhido pelo vendedor falha. Revisar
 *  periodicamente conforme o catálogo do OpenRouter muda. */
export const FREE_RETRY_MODELS: readonly string[] = [
  "qwen/qwen3-coder:free",
  "qwen/qwen3-next-80b-a3b-instruct:free",
  "google/gemma-4-31b-it:free",
  "tencent/hy3:free",
];

export function isCuratedFreeModel(slug: string): boolean {
  return FREE_RETRY_MODELS.includes(slug);
}

/** Escolhe até `count` modelos da lista curada, excluindo os já tentados nesse turno. */
export function pickRetryModels(alreadyTried: string[], count: number): string[] {
  return FREE_RETRY_MODELS.filter((m) => !alreadyTried.includes(m)).slice(0, count);
}
