# Modo IA (funil Telegram) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a cada funil Telegram um interruptor "Modo IA" que troca o motor
determinístico de callback fixo (`funnel-runtime.service.ts`) por um agente
conversacional com tool-calling (OpenRouter, chave própria do vendedor), que
conversa livremente e só aciona planos/order bump/packs/downsell/ranking quando
o assunto surge na conversa — reaproveitando 100% dos services de venda/PIX/
entrega já existentes.

**Architecture:** Um novo serviço `ai-mode-runtime.service.ts` é despachado por
`funnel-webhook.service.ts` no lugar de `handleFunnelEvent` quando o funil tem
`aiModeEnabled=true` e o contato não está degradado. Ele monta um system prompt
a partir da personalidade + `configJson`, busca histórico em `message_logs`,
chama o modelo escolhido via `lib/openrouter/client.ts` com tools que invocam
os MESMOS services do motor clássico (`funnel-sales.service`, `funnel-jobs.
service`, `funnel-analytics.service`). Fallback: se o modelo falhar, tenta uma
lista curada de modelos grátis; se tudo falhar, degrada o contato pro motor
clássico permanentemente (`telegram_contacts.ai_degraded_at`).

**Tech Stack:** TanStack Start (server functions), Drizzle ORM + Postgres,
Zod, OpenRouter API (chat completions, tool-calling, formato OpenAI-compatible),
React 19 + TanStack Query.

## Global Constraints

- Migração Drizzle: SEMPRE gerar via `npm run db:generate` (nunca escrever
  `migrations/meta/_journal.json` à mão) — o bug conhecido é o campo `"when"`
  ser comparado contra o MAX `created_at` já aplicado no banco; um valor menor
  faz a migração ser silenciosamente pulada mesmo imprimindo "sucesso".
- Segredo (chave OpenRouter) SEMPRE via `encryptSecret`/`decryptSecret` de
  `src/lib/crypto/secret-box.ts` — nunca em `configJson` puro, nunca devolvido
  em texto puro pra UI (só `aiApiKeyConfigured: boolean` — ver Task 3).
- Toda tool que envolve dinheiro recebe SÓ identificadores (`planId`, `packId`,
  `includeOrderBump: boolean`) — quem soma preço é sempre o service
  (`computeCart`/`criarCarrinho`), nunca o texto que o modelo de IA devolve.
- Reaproveitar sempre os services existentes já testados: `funnel-sales.
  service.ts` (`criarCarrinho`, `gerarPix`), `funnel-jobs.service.ts`
  (`scheduleJob`), `funnel-analytics.service.ts` (`topAssinantes`),
  `funnel-fulfillment.service.ts` (`fulfillPaidSale`) — nenhuma regra de
  negócio de venda é duplicada ou reimplementada.
- Modelos grátis curados pra auto-retry (fixos em código, não editáveis pelo
  vendedor): `qwen/qwen3-coder:free` (default), `qwen/qwen3-next-80b-a3b-instruct:free`,
  `google/gemma-4-31b-it:free`, `tencent/hy3:free`.
- Nomenclatura de UI: nunca usar a palavra "provedor" pro seletor de IA (o app
  já usa "provedor" pra Asaas/GGPix/OnlyUp) — usar "modelo de IA" / "família".

---

### Task 1: Migração — colunas novas em `funnels` e `telegram_contacts`

**Files:**
- Modify: `src/db/schema/funnels.ts`
- Modify: `src/db/schema/telegram-contacts.ts`
- Create: `migrations/0086_modo_ia.sql` (gerado, não escrito à mão)
- Test: `src/services/funnels/funnel.service.test.ts`

**Interfaces:**
- Produces: `funnels.aiModeEnabled: boolean`, `funnels.aiApiKeyEncrypted:
  string | null`, `telegramContacts.aiDegradedAt: Date | null` — usados por
  TODAS as tasks seguintes.

- [ ] **Step 1: Editar o schema Drizzle**

Em `src/db/schema/funnels.ts`, adicionar duas colunas ao `pgTable`:

```ts
// dentro de pgTable('funnels', { ...colunas existentes... })
  aiModeEnabled: boolean('ai_mode_enabled').notNull().default(false),
  aiApiKeyEncrypted: text('ai_api_key_encrypted'),
```

Adicionar `boolean` ao import do topo do arquivo:
`import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum, boolean } from 'drizzle-orm/pg-core';`

Em `src/db/schema/telegram-contacts.ts`, adicionar ao `pgTable`:

```ts
  aiDegradedAt: timestamp('ai_degraded_at', { withTimezone: true }),
```

- [ ] **Step 2: Gerar a migração**

Run: `npm run db:generate`
Expected: cria `migrations/0086_modo_ia.sql` com 3 `ALTER TABLE` (2 em
`funnels`, 1 em `telegram_contacts`) e uma nova entrada em
`migrations/meta/_journal.json` com `"when"` = timestamp real do momento em
que o comando rodou (NÃO editar esse arquivo manualmente).

- [ ] **Step 3: Aplicar localmente e testar**

Run: `npm run db:migrate` (usa `DATABASE_URL` do ambiente local de teste)
Expected: log confirma as 3 colunas aplicadas sem erro.

- [ ] **Step 4: Teste de regressão do schema**

```ts
// src/services/funnels/funnel.service.test.ts — adicionar dentro do describe existente
it('funil novo nasce com aiModeEnabled=false e aiApiKeyEncrypted=null', async () => {
  const { user } = await createUser();
  const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste IA' });
  expect(f.aiModeEnabled).toBe(false);
  expect(f.aiApiKeyEncrypted).toBeNull();
});
```

Run: `npx vitest run src/services/funnels/funnel.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/funnels.ts src/db/schema/telegram-contacts.ts migrations/0086_modo_ia.sql migrations/meta/_journal.json src/services/funnels/funnel.service.test.ts
git commit -m "feat(db): colunas ai_mode_enabled/ai_api_key_encrypted em funnels, ai_degraded_at em telegram_contacts"
```

---

### Task 2: `AiModeConfig` no schema de configuração do funil

**Files:**
- Modify: `src/domain/funnel/config-types.ts`
- Modify: `src/domain/funnel/config-schema.ts`
- Test: `src/domain/funnel/config-schema.test.ts` (criar se não existir, checar antes)

**Interfaces:**
- Consumes: nenhuma (raiz do domínio).
- Produces: `AiModeConfig` type, `FunnelConfig.aiMode`, validado por
  `FunnelConfigSchema`, com default em `defaultFunnelConfig()`. Usado por
  `AiModeTab.tsx` (Task 5) e `ai-mode-runtime.service.ts` (Task 7).

- [ ] **Step 1: Adicionar o tipo em `config-types.ts`**

No final de `src/domain/funnel/config-types.ts`, antes do bloco `// ---- Raiz`:

```ts
// ---- Aba Modo IA
export type AiModeConfig = {
  name: string;
  personality: string;
  model: string;
  autoRetryEnabled: boolean;
};
```

E adicionar `aiMode: AiModeConfig;` dentro de `FunnelConfig` (logo após `buttons:`):

```ts
export type FunnelConfig = {
  version: 1;
  bots: FunnelBotsConfig;
  welcome: WelcomeConfig;
  plans: PlanConfig[];
  upsellPlans: PlanConfig[];
  upsell: UpsellConfig;
  downsell: DownsellConfig;
  orderBump: OrderBumpConfig;
  packs: PacksConfig;
  payment: PaymentConfig;
  subscription: SubscriptionConfig;
  ranking: RankingConfig;
  buttons: CustomButtonConfig[];
  aiMode: AiModeConfig;
};
```

- [ ] **Step 2: Adicionar o schema Zod em `config-schema.ts`**

Antes de `export const FunnelConfigSchema`, adicionar:

```ts
export const AiModeConfigSchema = z.object({
  name: z.string().max(60),
  personality: z.string().max(2000),
  model: z.string().max(120),
  autoRetryEnabled: z.boolean(),
});
```

Adicionar `aiMode: AiModeConfigSchema,` dentro de `FunnelConfigSchema` (depois
de `buttons:`).

- [ ] **Step 3: Adicionar o default em `defaultFunnelConfig()`**

Depois de `buttons: [],` e antes do `};` de fechamento:

```ts
    aiMode: {
      name: "",
      personality: "",
      model: "qwen/qwen3-coder:free",
      autoRetryEnabled: false,
    },
```

Nota: `normalizeFunnelConfig` NÃO precisa de tratamento especial pra `aiMode`
— configs antigas no banco não têm essa chave, e `{...d, ...r}` já preserva o
default de `d` quando `r.aiMode` está ausente (mesmo comportamento de
`welcome`/`orderBump`, que também não têm merge explícito).

- [ ] **Step 4: Escrever o teste de regressão**

```ts
// src/domain/funnel/config-schema.test.ts
import { describe, it, expect } from 'vitest';
import { defaultFunnelConfig, normalizeFunnelConfig, validateFunnelConfig } from './config-schema';

describe('AiModeConfig', () => {
  it('default nasce desligado, com modelo grátis recomendado', () => {
    const cfg = defaultFunnelConfig();
    expect(cfg.aiMode).toEqual({
      name: '', personality: '', model: 'qwen/qwen3-coder:free', autoRetryEnabled: false,
    });
  });

  it('normalizeFunnelConfig preserva default de aiMode para config antiga sem essa chave', () => {
    const antiga = { ...defaultFunnelConfig() } as Record<string, unknown>;
    delete antiga.aiMode;
    const normalizado = normalizeFunnelConfig(antiga);
    expect(normalizado.aiMode.model).toBe('qwen/qwen3-coder:free');
  });

  it('validateFunnelConfig aceita aiMode customizado', () => {
    const cfg = { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: 'simpática', model: 'deepseek/deepseek-v4-flash', autoRetryEnabled: true } };
    const r = validateFunnelConfig(cfg);
    expect(r.ok).toBe(true);
  });
});
```

- [ ] **Step 2 (repeat): Run test to verify it fails primeiro, depois passa**

Run: `npx vitest run src/domain/funnel/config-schema.test.ts`
Expected (antes do Step 1-3): FAIL (`aiMode` não existe)
Expected (depois): PASS

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/config-types.ts src/domain/funnel/config-schema.ts src/domain/funnel/config-schema.test.ts
git commit -m "feat(funnel): AiModeConfig no schema de configuração do funil"
```

---

### Task 3: Serviços de leitura/escrita do Modo IA + redação de segredo na API

**Files:**
- Modify: `src/services/funnels/funnel.service.ts`
- Modify: `src/lib/api/funnel.functions.ts`
- Test: `src/services/funnels/funnel.service.test.ts`
- Test: `src/lib/api/funnel.functions.test.ts` (checar se existe antes de criar)

**Interfaces:**
- Consumes: `encryptSecret`/`decryptSecret` de `@/lib/crypto/secret-box`
  (Task 1 do CLAUDE.md global — já existe), `funnels` schema (Task 1).
- Produces: `setAiModeEnabled(db, userId, funnelId, enabled): Promise<Funnel>`,
  `setAiApiKey(db, userId, funnelId, apiKey): Promise<Funnel>`,
  `toClientFunnel(f: Funnel): SerializableFunnel` (redige `aiApiKeyEncrypted`)
  — usados por `AiModeTab.tsx` (Task 5) e `ai-mode-runtime.service.ts`
  (Task 7, via `getBotDecryptedToken`-like helper).

- [ ] **Step 1: Escrever os testes de serviço**

```ts
// src/services/funnels/funnel.service.test.ts — adicionar dentro do describe existente
describe('Modo IA — ativação e chave', () => {
  it('setAiModeEnabled liga/desliga o toggle sem tocar em configJson', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste' });
    const updated = await setAiModeEnabled(testDb, user.id, f.id, true);
    expect(updated.aiModeEnabled).toBe(true);
    expect(updated.configJson).toEqual(f.configJson);
  });

  it('setAiApiKey criptografa a chave; não aceita string vazia', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste' });
    const updated = await setAiApiKey(testDb, user.id, f.id, 'sk-or-v1-abc123');
    expect(updated.aiApiKeyEncrypted).not.toBeNull();
    expect(updated.aiApiKeyEncrypted).not.toContain('sk-or-v1-abc123');
    await expect(setAiApiKey(testDb, user.id, f.id, '')).rejects.toMatchObject({ code: 'INVALID_API_KEY' });
  });

  it('toClientFunnel nunca expõe aiApiKeyEncrypted, só aiApiKeyConfigured', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste' });
    const withKey = await setAiApiKey(testDb, user.id, f.id, 'sk-or-v1-abc123');
    const client = toClientFunnel(withKey);
    expect(client).not.toHaveProperty('aiApiKeyEncrypted');
    expect(client.aiApiKeyConfigured).toBe(true);
    const clientNoKey = toClientFunnel(f);
    expect(clientNoKey.aiApiKeyConfigured).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/funnels/funnel.service.test.ts`
Expected: FAIL (`setAiModeEnabled`/`setAiApiKey`/`toClientFunnel` não existem)

- [ ] **Step 3: Implementar em `funnel.service.ts`**

Adicionar ao final do arquivo (após `arquivarFunnel`):

```ts
export async function setAiModeEnabled(
  db: DB,
  userId: string,
  funnelId: string,
  enabled: boolean,
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db
    .update(funnels)
    .set({ aiModeEnabled: enabled, updatedAt: new Date() })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

export async function setAiApiKey(
  db: DB,
  userId: string,
  funnelId: string,
  apiKey: string,
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  if (!apiKey.trim()) throw new DomainError("chave da OpenRouter não pode ser vazia", "INVALID_API_KEY");
  const { encryptSecret } = await import("@/lib/crypto/secret-box");
  const [f] = await db
    .update(funnels)
    .set({ aiApiKeyEncrypted: encryptSecret(apiKey.trim()), updatedAt: new Date() })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

/** USO INTERNO (webhook/engine). Nunca exponha em server fn — retorna a chave em texto puro. */
export async function getFunnelAiApiKey(db: DB, funnelId: string): Promise<string | null> {
  const [f] = await db.select().from(funnels).where(eq(funnels.id, funnelId));
  if (!f?.aiApiKeyEncrypted) return null;
  const { decryptSecret } = await import("@/lib/crypto/secret-box");
  return decryptSecret(f.aiApiKeyEncrypted);
}
```

Adicionar `DomainError` ao import do topo: `import { NotFoundError, DomainError } from "@/lib/errors";`

- [ ] **Step 4: Run test to verify it passes (menos `toClientFunnel`)**

Run: `npx vitest run src/services/funnels/funnel.service.test.ts`
Expected: os 2 primeiros testes do describe novo PASSAM, o 3º (`toClientFunnel`) ainda FALHA.

- [ ] **Step 5: Implementar `toClientFunnel` e aplicar em TODOS os server fns que retornam Funnel**

Em `src/lib/api/funnel.functions.ts`, adicionar logo após o `type
SerializableFunnel = ...`:

```ts
function toClientFunnel(f: Record<string, unknown>): SerializableFunnel {
  const { aiApiKeyEncrypted, ...rest } = f;
  return { ...(rest as SerializableFunnel), aiApiKeyConfigured: !!aiApiKeyEncrypted };
}
```

Substituir, em CADA handler que hoje faz `as unknown as SerializableFunnel`
diretamente sobre um resultado de Funnel (não sobre array), por
`toClientFunnel(resultado as unknown as Record<string, unknown>)`. Isso se
aplica a: `createFunnelFn`, `getFunnelFn`, `updateFunnelConfigFn`,
`updateFunnelStatusFn`, `duplicateFunnelFn`. Exemplo (`getFunnelFn`):

```ts
export const getFunnelFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { obterFunnel } = await import("@/services/funnels/funnel.service");
    const f = await obterFunnel(getDb(), context.userId, data.funnelId);
    return toClientFunnel(f as unknown as Record<string, unknown>);
  });
```

Para `listFunnelsFn` (retorna array), aplicar `.map()`:

```ts
export const listFunnelsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { listarFunnels } = await import("@/services/funnels/funnel.service");
    const rows = await listarFunnels(getDb(), context.userId);
    return rows.map((f) => toClientFunnel(f as unknown as Record<string, unknown>));
  });
```

Adicionar os novos server fns no final do arquivo:

```ts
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
```

- [ ] **Step 6: Run test to verify it passes (todos)**

Run: `npx vitest run src/services/funnels/funnel.service.test.ts`
Expected: PASS (todos os testes do describe `Modo IA — ativação e chave`)

- [ ] **Step 7: Commit**

```bash
git add src/services/funnels/funnel.service.ts src/services/funnels/funnel.service.test.ts src/lib/api/funnel.functions.ts
git commit -m "feat(funnel): setAiModeEnabled/setAiApiKey + redação de segredo (toClientFunnel) em todos server fns de funil"
```

---

### Task 4: Cliente OpenRouter + catálogo curado de modelos

**Files:**
- Create: `src/lib/openrouter/client.ts`
- Create: `src/lib/openrouter/model-catalog.ts`
- Test: `src/lib/openrouter/client.test.ts`
- Test: `src/lib/openrouter/model-catalog.test.ts`

**Interfaces:**
- Produces: `chatCompletion(apiKey, input): Promise<ChatCompletionResult>`,
  `type Tool`, `type ToolCall`, `type ChatMessage`, `FREE_RETRY_MODELS: string[]`,
  `validateApiKey(apiKey): Promise<boolean>` — usados por
  `ai-mode-runtime.service.ts` (Task 7) e `AiModeTab.tsx`/`ModelPicker.tsx`
  (Task 5).

- [ ] **Step 1: Escrever os testes do cliente (mock de `fetch`)**

```ts
// src/lib/openrouter/client.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { chatCompletion, validateApiKey } from './client';

describe('openrouter client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('chatCompletion monta request OpenAI-compatible e retorna texto + tool_calls', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { role: 'assistant', content: 'Oi!', tool_calls: [
          { id: 'call_1', function: { name: 'list_plans', arguments: '{}' } },
        ] } }],
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const r = await chatCompletion('sk-or-fake', {
      model: 'qwen/qwen3-coder:free',
      system: 'Seja simpática.',
      messages: [{ role: 'user', content: 'oi' }],
      tools: [{ name: 'list_plans', description: 'lista planos', parameters: { type: 'object', properties: {} } }],
    });

    expect(r.text).toBe('Oi!');
    expect(r.toolCalls).toEqual([{ id: 'call_1', name: 'list_plans', arguments: {} }]);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(opts.headers.Authorization).toBe('Bearer sk-or-fake');
    const body = JSON.parse(opts.body);
    expect(body.model).toBe('qwen/qwen3-coder:free');
    expect(body.messages[0]).toEqual({ role: 'system', content: 'Seja simpática.' });
  });

  it('chatCompletion lança erro tipado em resposta não-ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => 'invalid key' }));
    await expect(chatCompletion('sk-bad', { model: 'x', system: '', messages: [], tools: [] }))
      .rejects.toMatchObject({ status: 401 });
  });

  it('validateApiKey retorna true/false sem gastar tokens de modelo pago', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: { limit: 10 } }) }));
    expect(await validateApiKey('sk-or-good')).toBe(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    expect(await validateApiKey('sk-or-bad')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/openrouter/client.test.ts`
Expected: FAIL (`./client` não existe)

- [ ] **Step 3: Implementar `client.ts`**

```ts
// src/lib/openrouter/client.ts
export type ChatRole = "system" | "user" | "assistant" | "tool";
export type ChatMessage = { role: ChatRole; content: string; toolCallId?: string; name?: string };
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
  input: { model: string; system: string; messages: ChatMessage[]; tools: Tool[] },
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
      })),
    ],
    tools: input.tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    })),
  };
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/openrouter/client.test.ts`
Expected: PASS

- [ ] **Step 5: Escrever teste + implementar catálogo curado**

```ts
// src/lib/openrouter/model-catalog.test.ts
import { describe, it, expect } from 'vitest';
import { FREE_RETRY_MODELS, isCuratedFreeModel } from './model-catalog';

describe('model-catalog', () => {
  it('lista curada tem exatamente os 4 modelos aprovados, na ordem de preferência', () => {
    expect(FREE_RETRY_MODELS).toEqual([
      'qwen/qwen3-coder:free',
      'qwen/qwen3-next-80b-a3b-instruct:free',
      'google/gemma-4-31b-it:free',
      'tencent/hy3:free',
    ]);
  });

  it('isCuratedFreeModel reconhece só os da lista curada', () => {
    expect(isCuratedFreeModel('qwen/qwen3-coder:free')).toBe(true);
    expect(isCuratedFreeModel('meta-llama/llama-3.3-70b-instruct:free')).toBe(false);
  });
});
```

```ts
// src/lib/openrouter/model-catalog.ts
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
```

- [ ] **Step 6: Run tests**

Run: `npx vitest run src/lib/openrouter/model-catalog.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/lib/openrouter/
git commit -m "feat(openrouter): cliente de chat completions com tool-calling + catálogo curado de modelos grátis"
```

---

### Task 5: `ModelPicker` + aba "Modo IA" no editor de funil (CHECKPOINT DEPLOY)

**Files:**
- Create: `src/lib/api/openrouter.functions.ts` (server fn pra listar catálogo + validar chave)
- Create: `src/components/funnels/shared/ModelPicker.tsx`
- Create: `src/components/funnels/tabs/AiModeTab.tsx`
- Modify: `src/components/funnels/FunnelTabs.tsx`
- Modify: `src/routes/app.meus-fluxos.$funnelId.tsx`

**Interfaces:**
- Consumes: `AiModeConfig` (Task 2), `setAiModeEnabledFn`/`setAiApiKeyFn`
  (Task 3), `validateApiKey`/`FREE_RETRY_MODELS` (Task 4).
- Produces: aba visual completa, sem lógica de runtime (isso é Task 7).

- [ ] **Step 1: Server fn de catálogo (lista estática + validação de chave)**

```ts
// src/lib/api/openrouter.functions.ts
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth-middleware";

/** Catálogo simplificado por família, pro seletor em 2 passos (autor -> modelo).
 *  Não busca o catálogo completo do OpenRouter em runtime (evita expor 400+ modelos
 *  não testados) — lista curada de famílias comuns + o pool de grátis testados
 *  sempre no topo de cada família que os contém. */
const CATALOG = [
  {
    author: "Qwen", authorSlug: "qwen",
    models: [
      { slug: "qwen/qwen3-coder:free", label: "Qwen3 Coder (grátis, recomendado)", free: true },
      { slug: "qwen/qwen3-next-80b-a3b-instruct:free", label: "Qwen3 Next 80B (grátis)", free: true },
    ],
  },
  {
    author: "Google", authorSlug: "google",
    models: [{ slug: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (grátis)", free: true }],
  },
  {
    author: "Tencent", authorSlug: "tencent",
    models: [{ slug: "tencent/hy3:free", label: "HY3 (grátis)", free: true }],
  },
  {
    author: "DeepSeek", authorSlug: "deepseek",
    models: [
      { slug: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash ($0.098/M)", free: false },
      { slug: "deepseek/deepseek-v4-pro", label: "DeepSeek V4 Pro ($0.435/M)", free: false },
    ],
  },
  {
    author: "z-ai", authorSlug: "z-ai",
    models: [{ slug: "z-ai/glm-5.2", label: "GLM 5.2 ($0.91/M)", free: false }],
  },
] as const;

export const listAiModelsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async () => CATALOG);

export const validateOpenRouterKeyFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ apiKey: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { validateApiKey } = await import("@/lib/openrouter/client");
    return { valid: await validateApiKey(data.apiKey) };
  });
```

- [ ] **Step 2: `ModelPicker.tsx`**

```tsx
// src/components/funnels/shared/ModelPicker.tsx
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { listAiModelsFn } from "@/lib/api/openrouter.functions";
import { cn } from "@/lib/utils";

export function ModelPicker({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const { data: catalog = [] } = useQuery({ queryKey: ["ai-models"], queryFn: () => listAiModelsFn() });
  const currentAuthor = useMemo(
    () => catalog.find((f) => f.models.some((m) => m.slug === value))?.authorSlug ?? catalog[0]?.authorSlug,
    [catalog, value],
  );
  const [authorSlug, setAuthorSlug] = useState<string | undefined>(currentAuthor);
  const family = catalog.find((f) => f.authorSlug === (authorSlug ?? currentAuthor));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {catalog.map((f) => {
          const hasFree = f.models.some((m) => m.free);
          const active = (authorSlug ?? currentAuthor) === f.authorSlug;
          return (
            <button
              key={f.authorSlug}
              type="button"
              onClick={() => setAuthorSlug(f.authorSlug)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                active ? "border-[#ff6a00] bg-[#ff6a00]/15 text-white" : "border-white/[0.08] text-white/60 hover:border-white/20",
              )}
            >
              {f.author}
              {hasFree && <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-400">grátis</span>}
            </button>
          );
        })}
      </div>
      <div className="space-y-1.5">
        {family?.models.map((m) => (
          <button
            key={m.slug}
            type="button"
            onClick={() => onChange(m.slug)}
            className={cn(
              "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors",
              value === m.slug ? "border-[#ff6a00] bg-[#ff6a00]/10" : "border-white/[0.08] hover:border-white/20",
            )}
          >
            <span>{m.label}</span>
            {m.free && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-400">Grátis</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: `AiModeTab.tsx`**

```tsx
// src/components/funnels/tabs/AiModeTab.tsx
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sparkles, ExternalLink, Loader2 } from "lucide-react";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { ModelPicker } from "@/components/funnels/shared/ModelPicker";
import { TelegramPreview } from "@/components/funnels/shared/TelegramPreview";
import { setAiModeEnabledFn, setAiApiKeyFn } from "@/lib/api/funnel.functions";
import { validateOpenRouterKeyFn } from "@/lib/api/openrouter.functions";

export function AiModeTab({
  funnelId,
  config,
  onChange,
  aiModeEnabled,
  aiApiKeyConfigured,
  onRemoteChange,
}: {
  funnelId: string;
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
  aiModeEnabled: boolean;
  aiApiKeyConfigured: boolean;
  onRemoteChange: () => void;
}) {
  const ai = config.aiMode;
  const set = (patch: Partial<typeof ai>) => onChange({ ...config, aiMode: { ...ai, ...patch } });
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [keyStatus, setKeyStatus] = useState<"idle" | "valid" | "invalid">("idle");

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => setAiModeEnabledFn({ data: { funnelId, enabled } }),
    onSuccess: () => { onRemoteChange(); toast.success("Modo IA atualizado"); },
    onError: () => toast.error("Não foi possível atualizar o Modo IA"),
  });

  const saveKey = useMutation({
    mutationFn: async () => {
      const { valid } = await validateOpenRouterKeyFn({ data: { apiKey: apiKeyDraft } });
      if (!valid) { setKeyStatus("invalid"); throw new Error("chave inválida"); }
      return setAiApiKeyFn({ data: { funnelId, apiKey: apiKeyDraft } });
    },
    onSuccess: () => { setKeyStatus("valid"); setApiKeyDraft(""); onRemoteChange(); toast.success("Chave salva"); },
    onError: () => toast.error("Chave da OpenRouter inválida"),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <ToggleCard
          title="Ativar Modo IA"
          description="Troca as respostas de botão fixo por uma conversa natural com IA — planos, order bump, downsell e packs continuam vindo da configuração das outras abas."
          enabled={aiModeEnabled}
          onToggle={(enabled) => toggle.mutate(enabled)}
        >
          <div className="space-y-4">
            <Field label="Nome da IA" htmlFor="">
              <Input value={ai.name} placeholder="Ex.: Bia" onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Personalidade" htmlFor="">
              <RichTextEditor
                value={ai.personality}
                onChange={(personality) => set({ personality })}
              />
              <p className="mt-1 text-xs text-white/40">
                Ex.: "Seja simpática, direta, use poucos emojis, nunca pareça um robô."
              </p>
            </Field>
            <Field label="Chave da OpenRouter" htmlFor="">
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={apiKeyDraft}
                  placeholder={aiApiKeyConfigured ? "•••••••• (configurada)" : "sk-or-v1-..."}
                  onChange={(e) => { setApiKeyDraft(e.target.value); setKeyStatus("idle"); }}
                />
                <button
                  type="button"
                  disabled={!apiKeyDraft || saveKey.isPending}
                  onClick={() => saveKey.mutate()}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-sm text-white/80 disabled:opacity-40"
                >
                  {saveKey.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Salvar"}
                </button>
              </div>
              <a
                href="https://openrouter.ai/keys" target="_blank" rel="noreferrer"
                className="mt-1 flex items-center gap-1 text-xs text-[#ff8a3d] hover:underline"
              >
                Pegar minha chave em openrouter.ai/keys <ExternalLink className="h-3 w-3" />
              </a>
              {keyStatus === "invalid" && <p className="mt-1 text-xs text-red-400">Chave inválida ou sem créditos.</p>}
            </Field>
            <Field label="Modelo de IA" htmlFor="">
              <ModelPicker value={ai.model} onChange={(model) => set({ model })} />
            </Field>
            <ToggleCard
              title="Tentar de novo sozinho"
              description="Se o modelo escolhido falhar, a IA tenta automaticamente outro modelo grátis antes de desistir."
              enabled={ai.autoRetryEnabled}
              onToggle={(autoRetryEnabled) => set({ autoRetryEnabled })}
            >
              <div />
            </ToggleCard>
          </div>
        </ToggleCard>
      </div>
      <div className="lg:sticky lg:top-16 h-fit space-y-2">
        <TelegramPreview text={config.welcome.message} buttons={config.welcome.ctaEnabled ? [{ label: config.welcome.ctaText }] : []} />
        {aiModeEnabled && (
          <p className="flex items-center gap-1.5 text-xs text-white/40">
            <Sparkles className="h-3.5 w-3.5 text-[#ff8a3d]" />
            A partir da 1ª resposta do cliente, quem responde é {ai.name || "a IA"}.
          </p>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Wire da aba nova em `FunnelTabs.tsx`**

Adicionar `"aiMode"` ao `FunnelTabKey` union e ao array `TABS` (com ícone
`Sparkles` de `lucide-react`, importado no topo):

```ts
export type FunnelTabKey =
  | "bots"
  | "welcome"
  | "plans"
  | "upsell"
  | "downsell"
  | "orderBump"
  | "packs"
  | "payment"
  | "subscription"
  | "ranking"
  | "aiMode"
  | "conversions"
  | "buttons";
```

```ts
  { key: "aiMode", label: "Modo IA", icon: Sparkles },
```
(inserir logo antes de `{ key: "conversions", ... }`)

- [ ] **Step 5: Wire em `app.meus-fluxos.$funnelId.tsx`**

Importar `AiModeTab` e `Sparkles`; adicionar ao array local `TABS` (mesma
posição, antes de `conversions`); adicionar o branch de render. O componente
precisa de `aiModeEnabled`/`aiApiKeyConfigured`, que vêm de `data` (o funil
carregado via `getFunnelFn`, já redigido pela Task 3):

```tsx
{tab === "aiMode" && (
  <AiModeTab
    funnelId={funnelId}
    config={current}
    onChange={onChange}
    aiModeEnabled={!!data.aiModeEnabled}
    aiApiKeyConfigured={!!data.aiApiKeyConfigured}
    onRemoteChange={() => qc.invalidateQueries({ queryKey: ["funnel", funnelId] })}
  />
)}
```

- [ ] **Step 6: Testar manualmente no browser**

Run: `npm run dev` (ou equivalente do projeto), abrir `/app/meus-fluxos/<id>`,
clicar na aba "Modo IA", ativar o toggle, colar uma chave de teste, escolher
um modelo, salvar. Confirmar que o toggle persiste após reload (via
`getFunnelFn`) e que a chave nunca aparece em texto puro na resposta de rede
(inspecionar aba Network do browser).

- [ ] **Step 7: Commit + deploy (checkpoint)**

```bash
git add src/lib/api/openrouter.functions.ts src/components/funnels/shared/ModelPicker.tsx src/components/funnels/tabs/AiModeTab.tsx src/components/funnels/FunnelTabs.tsx src/routes/app.meus-fluxos.\$funnelId.tsx
git commit -m "feat(funnel): aba Modo IA no editor — personalidade, chave OpenRouter, seletor de modelo"
```

Deploy: `pwd && git branch --show-current && vercel --prod --yes` (checkpoint
combinado — configuração completa e visível, mesmo sem runtime de IA ainda).

---

### Task 6: Log de mensagens de saída em `message_logs`

**Files:**
- Modify: `src/services/telegram/funnel-webhook.service.ts`
- Test: `src/services/telegram/funnel-webhook.service.test.ts` (checar se existe antes)

**Interfaces:**
- Produces: `logOutboundMessage(db, {botId, chatId, kind, contentJson}):
  Promise<void>` — exportado de `funnel-webhook.service.ts`, usado por
  `ai-mode-runtime.service.ts` (Task 7) pra registrar as respostas da IA.

**Por quê esta task existe:** hoje `message_logs` só grava mensagens
recebidas (`direction: 'in'`) — nenhuma resposta do bot é logada em lugar
nenhum. O Modo IA precisa reconstruir o histórico de conversa (usuário E IA)
a partir dessa tabela; sem logar as saídas, a IA perderia toda memória do que
ela mesma já disse.

- [ ] **Step 1: Escrever o teste**

```ts
// src/services/telegram/funnel-webhook.service.test.ts — adicionar
import { logOutboundMessage } from './funnel-webhook.service';
import { messageLogs } from '@/db/schema';
import { eq } from 'drizzle-orm';

it('logOutboundMessage grava direction=out em message_logs', async () => {
  await logOutboundMessage(testDb, { botId: 'bot-1', chatId: 'chat-1', kind: 'text', contentJson: { text: 'Oi!' } });
  const rows = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, 'bot-1'));
  expect(rows).toHaveLength(1);
  expect(rows[0].direction).toBe('out');
  expect(rows[0].contentJson).toEqual({ text: 'Oi!' });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/telegram/funnel-webhook.service.test.ts`
Expected: FAIL (`logOutboundMessage` não exportado)

- [ ] **Step 3: Implementar**

Em `src/services/telegram/funnel-webhook.service.ts`, adicionar (exportado):

```ts
export async function logOutboundMessage(
  db: DB,
  input: { botId: string; chatId: string; kind: string; contentJson: Record<string, unknown> },
): Promise<void> {
  await db.insert(messageLogs).values({
    botId: input.botId,
    chatId: input.chatId,
    direction: "out",
    kind: input.kind,
    contentJson: input.contentJson,
  });
}
```

(`DB` já precisa estar importado no arquivo — confirmar `import type { DB }
from "@/db/client";` no topo; se não estiver, adicionar.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/telegram/funnel-webhook.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/telegram/funnel-webhook.service.ts src/services/telegram/funnel-webhook.service.test.ts
git commit -m "feat(telegram): logOutboundMessage — grava respostas do bot em message_logs (pré-requisito de histórico do Modo IA)"
```

---

### Task 7: `ai-mode-runtime.service.ts` — motor de conversa + tools

**Files:**
- Create: `src/services/funnels/ai-mode-runtime.service.ts`
- Test: `src/services/funnels/ai-mode-runtime.service.test.ts`

**Interfaces:**
- Consumes: `chatCompletion`/`OpenRouterError` (Task 4), `pickRetryModels`
  (Task 4), `getFunnelAiApiKey` (Task 3), `logOutboundMessage` (Task 6),
  `criarCarrinho`/`gerarPix` (`funnel-sales.service.ts`), `scheduleJob`
  (`funnel-jobs.service.ts`), `topAssinantes` (`funnel-analytics.service.ts`),
  `sendMediaAssets` (`lib/telegram/send-media.ts`), `upsertContact`/`logEvent`
  (`funnel-events.service.ts`).
- Produces: `handleAiModeEvent(db, {botId, ev}): Promise<void>` — chamado por
  `funnel-webhook.service.ts` (Task 8) no lugar de `handleFunnelEvent` quando
  `funnel.aiModeEnabled && !contact.aiDegradedAt`.

- [ ] **Step 1: Escrever os testes principais (mock de `chatCompletion`)**

```ts
// src/services/funnels/ai-mode-runtime.service.test.ts
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarFunnel } from '@/services/funnels/funnel.service';
import { setAiModeEnabled, setAiApiKey } from '@/services/funnels/funnel.service';
import { atualizarConfig } from '@/services/funnels/funnel-config.service';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';
import { funnelBots, telegramBots, telegramContacts, messageLogs, funnelSales } from '@/db/schema';
import { encryptSecret } from '@/lib/crypto/secret-box';
import { eq } from 'drizzle-orm';
import * as openrouter from '@/lib/openrouter/client';
import { handleAiModeEvent } from './ai-mode-runtime.service';

vi.mock('@/lib/payments/instance', () => ({
  getPix: async () => ({ criarCobranca: async () => ({}) }),
}));

async function setupBotEFunil(userId: string) {
  const [bot] = await testDb.insert(telegramBots).values({
    userId, name: 'Bot Teste', username: 'testebot', telegramBotId: '1',
    tokenEncrypted: encryptSecret('123:fake-token'), tokenMask: '****', webhookSecret: 'sec',
  }).returning();
  const funnel = await criarFunnel(testDb, { userId, name: 'Funil IA' });
  await testDb.insert(funnelBots).values({ userId, funnelId: funnel.id, botId: bot.id });
  await setAiModeEnabled(testDb, userId, funnel.id, true);
  await setAiApiKey(testDb, userId, funnel.id, 'sk-or-fake');
  const cfg = { ...defaultFunnelConfig(), plans: [{
    id: 'p1', name: 'Básico', priceCents: 1000, duration: 'monthly' as const, buttonColor: 'default' as const,
    deliveryMode: 'default' as const, delivery: null, customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
  }] };
  await atualizarConfig(testDb, userId, funnel.id, cfg);
  return { bot, funnel };
}

describe('ai-mode-runtime', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  afterEach(() => vi.restoreAllMocks());

  it('responde em texto simples sem chamar nenhuma tool', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: 'Oi! Sou a Bia 😊', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: { kind: 'message', telegramUserId: 'u1', chatId: 'c1', firstName: 'João', lastName: null, username: null, languageCode: null, text: 'quem é você?', startParameter: null, callbackData: null, callbackQueryId: null },
    });

    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi! Sou a Bia 😊')).toBe(true);
  });

  it('tool generate_pix cria venda com valor calculado pelo servidor, não pelo modelo', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce({ text: '', toolCalls: [{ id: 'call_1', name: 'generate_pix', arguments: { planId: 'p1', includeOrderBump: false } }] })
      .mockResolvedValueOnce({ text: 'Aqui está seu PIX!', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: { kind: 'message', telegramUserId: 'u2', chatId: 'c2', firstName: 'Ana', lastName: null, username: null, languageCode: null, text: 'quero o básico', startParameter: null, callbackData: null, callbackQueryId: null },
    });

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1);
    expect(sales[0].totalCents).toBe(1000); // preço do plano, não algo que o modelo poderia inventar
  });

  it('fallback: modelo falha, tenta modelo grátis curado, sucesso na 2ª tentativa', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    vi.spyOn(openrouter, 'chatCompletion')
      .mockRejectedValueOnce(new (await import('@/lib/openrouter/client')).OpenRouterError('falhou', 500))
      .mockResolvedValueOnce({ text: 'Oi, tudo bem?', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: { kind: 'message', telegramUserId: 'u3', chatId: 'c3', firstName: 'Léo', lastName: null, username: null, languageCode: null, text: 'oi', startParameter: null, callbackData: null, callbackQueryId: null },
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u3'));
    expect(contact.aiDegradedAt).toBeNull();
  });

  it('fallback esgotado: degrada o contato (ai_degraded_at) sem lançar exceção', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    const { OpenRouterError } = await import('@/lib/openrouter/client');
    vi.spyOn(openrouter, 'chatCompletion').mockRejectedValue(new OpenRouterError('falhou', 500));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: { kind: 'message', telegramUserId: 'u4', chatId: 'c4', firstName: 'Zé', lastName: null, username: null, languageCode: null, text: 'oi', startParameter: null, callbackData: null, callbackQueryId: null },
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u4'));
    expect(contact.aiDegradedAt).not.toBeNull();
  });

  it('contato já degradado não chama chatCompletion de novo', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    await testDb.insert(telegramContacts).values({
      userId: user.id, botId: bot.id, telegramUserId: 'u5', chatId: 'c5', aiDegradedAt: new Date(),
    });
    const spy = vi.spyOn(openrouter, 'chatCompletion');

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: { kind: 'message', telegramUserId: 'u5', chatId: 'c5', firstName: null, lastName: null, username: null, languageCode: null, text: 'oi', startParameter: null, callbackData: null, callbackQueryId: null },
    });

    expect(spy).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/funnels/ai-mode-runtime.service.test.ts`
Expected: FAIL (`./ai-mode-runtime.service` não existe)

- [ ] **Step 3: Implementar `ai-mode-runtime.service.ts`**

```ts
// src/services/funnels/ai-mode-runtime.service.ts
import { eq, and, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { NormalizedEvent } from "@/lib/telegram/types";
import { telegramContacts, messageLogs } from "@/db/schema";
import { getActiveFunnelForBot } from "./funnel-runtime.service";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";
import type { Tool, ChatMessage, ToolCall } from "@/lib/openrouter/client";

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
  ctx: { funnel: import("@/db/schema").Funnel; cfg: ReturnType<typeof normalizeFunnelConfig>; botId: string; chatId: string; contactId: string; tg: import("@/lib/telegram/types").TelegramClient },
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
    const items = [{ id: plan.id, type: "plan" as const, name: plan.name, priceCents: plan.priceCents, quantity: 1 }];
    if (includeOrderBump && cfg.orderBump.initial.enabled) {
      items.push({ id: `bump:${plan.id}`, type: "order_bump" as const, name: cfg.orderBump.initial.name, priceCents: cfg.orderBump.initial.priceCents, quantity: 1 });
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
      continue; // tenta o próximo modelo da lista
    }
  }

  // Todas as tentativas falharam: degrada o contato e processa esta mensagem pelo motor clássico.
  await markDegraded(db, contact.id);
  await handleFunnelEvent(db, { botId, ev });
}
```

Nota: `messageLogs` (import de `@/db/schema`) só é usado por `loadHistory`
neste arquivo — o log de saída reaproveita `logOutboundMessage` (Task 6) em
vez de duplicar a lógica de insert.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/funnels/ai-mode-runtime.service.test.ts`
Expected: PASS (todos os 6 testes)

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/ai-mode-runtime.service.ts src/services/funnels/ai-mode-runtime.service.test.ts
git commit -m "feat(funnel): ai-mode-runtime — motor de conversa com tool-calling, fallback e degradação de contato"
```

---

### Task 8: Dispatch no webhook (CHECKPOINT DEPLOY)

**Files:**
- Modify: `src/services/telegram/funnel-webhook.service.ts`
- Test: `src/services/telegram/funnel-webhook.service.test.ts`

**Interfaces:**
- Consumes: `handleAiModeEvent` (Task 7), `handleFunnelEvent` (existente).
- Produces: dispatch condicional funcionando de ponta a ponta via webhook real.

- [ ] **Step 1: Escrever o teste de dispatch**

```ts
// src/services/telegram/funnel-webhook.service.test.ts — adicionar
import * as aiRuntime from '@/services/funnels/ai-mode-runtime.service';
import * as classicRuntime from '@/services/funnels/funnel-runtime.service';

it('despacha pro motor de IA quando funil tem aiModeEnabled=true', async () => {
  const aiSpy = vi.spyOn(aiRuntime, 'handleAiModeEvent').mockResolvedValue(undefined);
  const classicSpy = vi.spyOn(classicRuntime, 'handleFunnelEvent').mockResolvedValue(undefined);
  // ...setup de bot com funil aiModeEnabled=true (reaproveitar helper de setup já existente no describe)...
  await handleFunnelWebhook(testDb, { botId: bot.id, secret: bot.webhookSecret, secretHeader: null, rawBody: JSON.stringify({ message: { chat: { id: 1 }, text: 'oi', from: { id: 1, first_name: 'X' } } }) });
  expect(aiSpy).toHaveBeenCalled();
  expect(classicSpy).not.toHaveBeenCalled();
});
```

(Ajustar o setup exato de `bot`/`rawBody` conforme os helpers já existentes
no arquivo de teste atual — usar o mesmo padrão dos testes de
`handleFunnelWebhook` já presentes.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/telegram/funnel-webhook.service.test.ts`
Expected: FAIL (dispatch ainda sempre chama `handleFunnelEvent`)

- [ ] **Step 3: Implementar o dispatch condicional**

Em `funnel-webhook.service.ts`, no trecho final de `handleFunnelWebhook`
(depois do log de `messageLogs` inbound), trocar:

```ts
  try {
    await handleFunnelEvent(db, { botId: bot.id, ev });
  } catch (e) {
    console.error("[funnel-webhook] dispatch falhou", e);
  }
  return { status: 200 };
```

por:

```ts
  try {
    const { getActiveFunnelForBot } = await import("@/services/funnels/funnel-runtime.service");
    const funnel = await getActiveFunnelForBot(db, bot.id);
    if (funnel?.aiModeEnabled) {
      const { handleAiModeEvent } = await import("@/services/funnels/ai-mode-runtime.service");
      await handleAiModeEvent(db, { botId: bot.id, ev });
    } else {
      await handleFunnelEvent(db, { botId: bot.id, ev });
    }
  } catch (e) {
    console.error("[funnel-webhook] dispatch falhou", e);
  }
  return { status: 200 };
```

(O import estático de `handleFunnelEvent` já existe no topo do arquivo —
manter; os dois novos usos são `import()` dinâmico pra não criar ciclo,
seguindo o padrão já usado no resto do arquivo.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/telegram/funnel-webhook.service.test.ts`
Expected: PASS

- [ ] **Step 5: Rodar TODA a suíte de funil pra garantir zero regressão**

Run: `npx vitest run src/services/funnels/ src/services/telegram/`
Expected: PASS (nenhum teste do motor clássico quebrou)

- [ ] **Step 6: Commit + deploy (checkpoint)**

```bash
git add src/services/telegram/funnel-webhook.service.ts src/services/telegram/funnel-webhook.service.test.ts
git commit -m "feat(funnel): despacha webhook pro Modo IA quando funil tem aiModeEnabled ativo"
```

Deploy: `pwd && git branch --show-current && vercel --prod --yes`. A partir
daqui, o Modo IA já funciona de ponta a ponta pra planos + order bump + packs
+ ranking (testar manualmente com um bot real e chave OpenRouter de teste).

---

### Task 9: Downsell com mensagem gerada pela IA

**Files:**
- Modify: `src/services/funnels/funnel-jobs.service.ts`
- Test: `src/services/funnels/funnel-jobs.service.test.ts`

**Interfaces:**
- Consumes: `chatCompletion` (Task 4), `getFunnelAiApiKey` (Task 3).
- Produces: `sendDownsellSequence` gera texto natural quando
  `funnel.aiModeEnabled`, mantendo o AGENDAMENTO idêntico (sem mudança na
  lógica de `scheduleJob`/`processDueJobs`).

- [ ] **Step 1: Escrever o teste**

```ts
// src/services/funnels/funnel-jobs.service.test.ts — adicionar
import * as openrouter from '@/lib/openrouter/client';

it('downsell com Modo IA ativo gera o texto via IA, mantendo o mesmo agendamento', async () => {
  // ...setup: funil com aiModeEnabled=true, aiApiKey configurada, downsell.generalSequences com 1 seq enabled...
  vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: 'Ei, ainda dá tempo de garantir seu plano!', toolCalls: [] });
  await scheduleJob(testDb, { userId: user.id, funnelId: funnel.id, botId: bot.id, contactId: contact.id, kind: 'downsell_general', scheduledAt: new Date(Date.now() - 1000), payload: { sequenceId: seq.id } });
  const r = await processDueJobs(testDb);
  expect(r.processed).toBe(1);
  // ...assert que tg.sendMessage foi chamado com o texto gerado pela IA, não com seq.message...
});
```

(Seguir o mesmo padrão de mock de `getBotDecryptedToken`/`telegramFor` já
usado nos testes existentes de `funnel-jobs.service.test.ts` — checar o
arquivo antes de escrever pra reaproveitar os helpers de setup exatos.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts`
Expected: FAIL (mensagem enviada ainda é `seq.message`, não a gerada por IA)

- [ ] **Step 3: Implementar**

Em `sendDownsellSequence` (e de forma análoga em `sendUpsellSequence`, se
`aiModeEnabled` também se aplicar a upsell — plano restringe a downsell
primeiro por ser o caso citado na spec; upsell fica pra uma iteração futura
se necessário), trocar o envio de `seq.message` fixo por uma composição via
IA quando o funil tem Modo IA ativo:

```ts
async function composeMessage(db: DB, funnel: import("@/db/schema").Funnel, fallback: string, systemHint: string): Promise<string> {
  if (!funnel.aiModeEnabled) return fallback;
  const { getFunnelAiApiKey } = await import("./funnel.service");
  const apiKey = await getFunnelAiApiKey(db, funnel.id);
  if (!apiKey) return fallback;
  try {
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
    return fallback; // qualquer falha de IA aqui cai pro template configurado, nunca quebra o downsell
  }
}
```

Em `sendDownsellSequence`, substituir a linha
`await tg.sendMessage({ chatId: contact.chatId, text: seq.message, buttons });`
por:

```ts
  const text = await composeMessage(db, funnel, seq.message, "O PIX desse cliente venceu sem pagamento — gere um lembrete natural e curto, sem parecer um robô.");
  await tg.sendMessage({ chatId: contact.chatId, text, buttons });
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts`
Expected: PASS

- [ ] **Step 5: Rodar a suíte inteira de jobs pra garantir zero regressão no fluxo clássico (aiModeEnabled=false)**

Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts`
Expected: PASS — os testes PRÉ-EXISTENTES (sem Modo IA) devem continuar
passando exatamente como antes, já que `composeMessage` retorna `fallback`
quando `aiModeEnabled` é falso.

- [ ] **Step 6: Commit**

```bash
git add src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-jobs.service.test.ts
git commit -m "feat(funnel): downsell usa mensagem gerada pela IA quando Modo IA está ativo, mantendo o template como fallback"
```

---

### Task 10: Confirmação de pagamento com mensagem gerada pela IA (CHECKPOINT DEPLOY)

**Files:**
- Modify: `src/services/funnels/funnel-fulfillment.service.ts`
- Test: `src/services/funnels/funnel-fulfillment.service.test.ts`

**Interfaces:**
- Consumes: mesma função `composeMessage` — **duplicar** localmente neste
  arquivo (não importar de `funnel-jobs.service.ts`, que é um módulo de
  domínio diferente) OU extrair pra um local compartilhado. Decisão: extrair
  pra `src/services/funnels/ai-message-compose.service.ts` nesta task, e
  ajustar `funnel-jobs.service.ts` (Task 9) pra importar de lá — evita
  duplicação de lógica entre downsell e confirmação de pagamento.

- [ ] **Step 1: Extrair `composeMessage` pra um serviço compartilhado**

Criar `src/services/funnels/ai-message-compose.service.ts`:

```ts
// src/services/funnels/ai-message-compose.service.ts
import type { DB } from "@/db/client";
import type { Funnel } from "@/db/schema";

/** Compõe uma mensagem via IA se o funil tem Modo IA ativo; senão devolve o
 *  fallback fixo (template configurado nas abas Downsell/Pagamento). Nunca
 *  lança — qualquer falha de IA aqui cai pro fallback, pra nunca travar um
 *  fluxo crítico de dinheiro (downsell, confirmação de pagamento). */
export async function composeMessage(
  db: DB,
  funnel: Funnel,
  fallback: string,
  systemHint: string,
): Promise<string> {
  if (!funnel.aiModeEnabled) return fallback;
  const { getFunnelAiApiKey } = await import("./funnel.service");
  const apiKey = await getFunnelAiApiKey(db, funnel.id);
  if (!apiKey) return fallback;
  try {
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
    return fallback;
  }
}
```

Remover a função `composeMessage` local de `funnel-jobs.service.ts` (Task 9)
e trocar por `import { composeMessage } from "./ai-message-compose.service";`
no topo do arquivo.

- [ ] **Step 2: Escrever o teste de fulfillment**

```ts
// src/services/funnels/funnel-fulfillment.service.test.ts — adicionar
import * as openrouter from '@/lib/openrouter/client';

it('mensagem de pagamento aprovado é gerada pela IA quando Modo IA está ativo', async () => {
  // ...setup: funil com aiModeEnabled=true + aiApiKey, venda paga...
  vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: 'Prontinho, você já tem acesso! 🎉', toolCalls: [] });
  await fulfillPaidSale(testDb, cobrancaId);
  // ...assert tg.sendMessage foi chamado com o texto gerado pela IA, não com approved.message...
});

it('sem Modo IA, mantém o comportamento existente (template fixo)', async () => {
  // ...reaproveita um teste JÁ EXISTENTE do arquivo, sem tocar — só confirma que continua passando...
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/services/funnels/funnel-fulfillment.service.test.ts`
Expected: FAIL (mensagem ainda é `approved.message` fixo)

- [ ] **Step 4: Implementar em `deliver()`**

Em `funnel-fulfillment.service.ts`, trocar:

```ts
  const approved = funnel.configJson.payment.approved;
  await sendMediaAssets(tg, contact.chatId, approved.media);
  if (approved.message) await tg.sendMessage({ chatId: contact.chatId, text: approved.message });
```

por:

```ts
  const approved = funnel.configJson.payment.approved;
  await sendMediaAssets(tg, contact.chatId, approved.media);
  const { composeMessage } = await import("./ai-message-compose.service");
  const text = await composeMessage(db, funnel, approved.message, "O pagamento desse cliente acabou de ser confirmado — avise naturalmente que já pode aproveitar.");
  if (text) await tg.sendMessage({ chatId: contact.chatId, text });
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/services/funnels/funnel-fulfillment.service.test.ts`
Expected: PASS (incluindo TODOS os testes pré-existentes do arquivo, sem
regressão)

- [ ] **Step 6: Rodar a suíte inteira de funis uma última vez**

Run: `npx vitest run src/services/funnels/ src/services/telegram/ src/lib/openrouter/ src/domain/funnel/`
Expected: PASS (suite completa, zero regressão em qualquer parte do motor
clássico)

- [ ] **Step 7: Commit + deploy (checkpoint final)**

```bash
git add src/services/funnels/ai-message-compose.service.ts src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-fulfillment.service.ts src/services/funnels/funnel-fulfillment.service.test.ts
git commit -m "feat(funnel): confirmação de pagamento usa mensagem gerada pela IA quando Modo IA está ativo; extrai composeMessage compartilhado"
```

Deploy: `pwd && git branch --show-current && vercel --prod --yes`.

---

### Task 11: Indicador de "digitando…" (polish, dá o tom de humano de verdade)

**Files:**
- Modify: `src/services/funnels/ai-mode-runtime.service.ts`

**Interfaces:**
- Consumes: `tg.sendChatAction` (já existe na interface `TelegramClient`).
- Produces: nenhuma interface nova — só polish de UX conversacional.

**Por quê esta task existe:** o usuário pediu explicitamente "quero que ela
atue como humano mesmo". `ai-mode-runtime.service.ts` já chama
`tg.sendChatAction(ev.chatId, "typing")` uma vez antes do loop de tentativas
(Task 7, Step 3) — esta task refina isso: repetir o "digitando…" durante
qualquer chamada de tool que envolva I/O de rede (ex.: gerar PIX demora ~1-2s
falando com o provider), pra não haver um silêncio percebido entre "digitando"
e a resposta final chegar minutos depois se algo travar.

- [ ] **Step 1: Reenviar o typing indicator antes de cada tool call**

Em `ai-mode-runtime.service.ts`, dentro do loop `for (const call of
result.toolCalls)`, adicionar antes de `executeTool`:

```ts
      for (const call of result.toolCalls) {
        await tg.sendChatAction(ev.chatId, "typing");
        const toolResult = await executeTool(db, { funnel, cfg, botId, chatId: ev.chatId, contactId: contact.id, tg }, call);
```

- [ ] **Step 2: Testar manualmente**

Run: enviar uma mensagem tipo "quero o plano X" pro bot real de teste (mesmo
fluxo da Task 8) e observar no Telegram o indicador "digitando..." aparecer
de forma contínua até a resposta final (não apenas um flash antes de travar).

- [ ] **Step 3: Commit**

```bash
git add src/services/funnels/ai-mode-runtime.service.ts
git commit -m "polish(funnel): repete indicador de digitando durante execução de tool calls no Modo IA"
```

---

## Revisão final (antes de considerar o plano concluído)

- [ ] Rodar a suíte inteira do projeto: `npx vitest run`
- [ ] Rodar typecheck: `npx tsc --noEmit -p .`
- [ ] Grep de segurança: confirmar que `aiApiKeyEncrypted` NUNCA aparece em
  nenhuma resposta JSON de `src/lib/api/*.functions.ts` fora de
  `funnel.service.ts`/`ai-message-compose.service.ts`/`ai-mode-runtime.
  service.ts` (uso interno server-side apenas):
  `grep -rn "aiApiKeyEncrypted" src/lib/api/`
  Expected: só aparece dentro de `toClientFunnel` (que a REMOVE do objeto
  antes de retornar).
- [ ] Testar manualmente de ponta a ponta com um bot real: `/start` →
  conversa livre → "quero ver os planos" → escolher plano → order bump (se
  ativo) → PIX → pagar → mensagem de confirmação gerada pela IA.
- [ ] Confirmar que um funil com `aiModeEnabled=false` continua 100%
  idêntico ao comportamento anterior a este plano (motor clássico
  intocado).
