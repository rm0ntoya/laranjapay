export type ChatRole = "system" | "user" | "assistant" | "tool";
export type ChatMessage = {
  role: ChatRole;
  content: string;
  toolCallId?: string;
  name?: string;
  toolCalls?: { id: string; name: string; arguments: Record<string, unknown> }[];
};
export type Tool = { name: string; description: string; parameters: Record<string, unknown> };
export type ToolCall = { id: string; name: string; arguments: Record<string, unknown> };
export type ChatCompletionResult = { text: string; toolCalls: ToolCall[] };

export class OpenRouterError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "OpenRouterError";
  }
}

/** Chama o endpoint de chat completions do OpenRouter (formato OpenAI-compatible).
 *  Sem proxy — API pública, não exige IP fixo (diferente de Asaas/OnlyUp/GGPix). */
export async function chatCompletion(
  apiKey: string,
  input: {
    model: string;
    system: string;
    messages: ChatMessage[];
    tools: Tool[];
    // Quando presente, força o provedor a restringir a saída bruta do modelo a
    // JSON válido (suportado por modelos OpenAI-compatible). NÃO garante o nosso
    // schema específico — só reduz a frequência de JSON malformado na fonte; a
    // validação do formato exato continua sendo feita por Zod no chamador. Quando
    // OMITIDO, o body sai byte-idêntico ao de antes desta feature (sem a chave
    // `response_format`), preservando o outro chamador (funnel-jobs.service.ts).
    responseFormat?: { type: "json_object" };
  },
): Promise<ChatCompletionResult> {
  const body = {
    model: input.model,
    messages: [
      { role: "system", content: input.system },
      ...input.messages.map((m) => ({
        role: m.role,
        content: m.content,
        ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
        ...(m.name ? { name: m.name } : {}),
        ...(m.role === "assistant" && m.toolCalls && m.toolCalls.length > 0
          ? {
              tool_calls: m.toolCalls.map((tc) => ({
                id: tc.id,
                type: "function",
                function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
              })),
            }
          : {}),
      })),
    ],
    tools: input.tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    })),
    ...(input.responseFormat ? { response_format: input.responseFormat } : {}),
  };
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://www.laranja.site",
        "X-Title": "LaranjaPay Modo IA",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new OpenRouterError(`openrouter respondeu ${res.status}: ${detail}`, res.status);
    }
    const json = await res.json();
    const msg = json.choices?.[0]?.message ?? {};
    const toolCalls: ToolCall[] = (msg.tool_calls ?? []).map((tc: { id: string; function: { name: string; arguments: string } }) => ({
      id: tc.id,
      name: tc.function.name,
      arguments: JSON.parse(tc.function.arguments || "{}"),
    }));
    return { text: msg.content ?? "", toolCalls };
  } catch (err) {
    if (err instanceof OpenRouterError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new OpenRouterError(`openrouter falhou: ${message}`, 0);
  }
}

/** Valida a chave sem gastar tokens de modelo — usa o endpoint de créditos do OpenRouter. */
export async function validateApiKey(apiKey: string): Promise<boolean> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/credits", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
