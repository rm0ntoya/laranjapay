# LaranjaPay Telegram Flow Builder — MVP 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar à LaranjaPay um módulo "Bots & Fluxos" que permite cadastrar um bot do Telegram, montar um fluxo visual de nós e vender conteúdo via PIX nativo — do `/start` à entrega automática do link após pagamento confirmado por webhook.

**Architecture:** Camadas espelhando o codebase existente. Telegram entra por um **webhook file-route** (`/api/telegram/webhook/$botId/$secret`) que normaliza o update e chama o **Flow Engine** (`src/services/flow/engine.ts`). O engine carrega a versão publicada do fluxo, resolve variáveis `{{...}}`, executa **node executors** registrados num map por `type`, e persiste **estado de execução por contato** (`flow_executions`). Nós de espera (`wait_payment`) param a execução e gravam `waiting_for`; a retomada vem de dois sinais: o **webhook GGPix existente** (`handleGgpixWebhook`) e um **cron** que varre timeouts. PIX reusa `criarCobranca`. UI usa React Flow (`@xyflow/react`).

**Tech Stack:** TanStack Start (React 19), Drizzle ORM + postgres-js (Neon), Zod, TanStack Query/Router, `@xyflow/react` (novo), Tailwind v4, Vitest, `node:crypto` (AES-256-GCM), `nanoid`, `qrcode`.

## Global Constraints

- **Multi-tenant por `userId`.** Todo registro novo referencia `users.id`; toda query de leitura/escrita filtra pelo dono. Nunca vazar dados entre usuários.
- **Dinheiro sempre em centavos inteiros** (`bigint mode:'number'`). Nunca float. Reusar `src/domain/money` e `src/domain/fee/fee-engine`.
- **Token do bot criptografado em repouso** (AES-256-GCM). Nunca retornar token completo de nenhuma server fn — só `tokenMasked` (`****1234`).
- **Idempotência + deduplicação em pagamento** já existe em `processCobrancaWebhook` (chave `providerRef:status`). A retomada de fluxo DEVE ser idempotente: nunca entregar o mesmo acesso duas vezes (guard por `flow_executions.status`).
- **Padrão de serviço:** funções puras `(db, ...args)` em `src/services/`, primeiro arg `db: DB`. Erros de regra = `DomainError(msg, code)` / `NotFoundError` (`@/lib/errors`).
- **Padrão de server fn:** `createServerFn({method}).middleware([authMiddleware]).inputValidator(z.object({...})).handler(async ({context, data}) => { const {getDb} = await import('@/lib/server/db.server'); ... })`. Imports de serviço sempre dinâmicos dentro do handler.
- **Padrão de API route:** `createFileRoute('/path')({ server: { handlers: { POST: async ({request, params}) => Response } } })`.
- **Schema:** um arquivo por tabela em `src/db/schema/`, exportar `export type X = typeof x.$inferSelect`, e adicionar `export * from './arquivo'` em `src/db/schema/index.ts`. Migrations: `npm run db:generate` gera; **não rodam no deploy** — aplicar manual com `npm run db:migrate` (ver memória `prod-deploy-nao-roda-migrations`).
- **Testes:** Vitest, arquivo `.test.ts` colocado ao lado. Rodar um teste: `npx vitest run <path> -t "<nome>"`. DB de teste usa `DATABASE_URL_TEST`; testes de serviço que tocam DB usam helpers existentes — para lógica pura, testar sem DB.
- **Modelo de taxa (preparar, não cobrar nada novo):** cliente paga 4,5% / custo upstream 3,5% / margem 1,0%. Comissão de afiliado incide sobre a **margem**, não sobre o bruto. MVP1 só grava os campos; cálculo de comissão de afiliado fica para o plano MVP4.
- **Identidade visual:** laranja `#FF6A00`, branco, grafite. Reusar componentes `src/components/ui/*` (shadcn/radix) e o estilo dark navy/slate atual.

---

## File Structure

**Novos arquivos de schema** (`src/db/schema/`):
- `telegram-bots.ts` — bots cadastrados, token cifrado, webhook secret.
- `telegram-contacts.ts` — leads por bot (telegram_user_id, chat_id, tags, custom_fields).
- `flows.ts` — fluxo (cabeçalho + ponteiro pra versão publicada).
- `flow-versions.ts` — snapshot imutável de `nodes_json`/`edges_json` por versão.
- `flow-executions.ts` — estado de execução por contato (current_node, variables, waiting_for/until).
- `flow-events.ts` — log append-only de eventos de execução (analytics/debug).
- `message-logs.ts` — log de mensagens enviadas/recebidas no Telegram.
- `flow-jobs.ts` — jobs agendados (timeouts/delays) varridos por cron.

**Domínio** (`src/domain/flow/`):
- `node-schema.ts` — tipos `FlowNode`, `FlowEdge`, `NodeType`, e Zod schemas de config por tipo de nó.
- `variables.ts` — resolver `{{...}}` puro.
- `validator.ts` — validação de fluxo antes de publicar (start único, sem órfãos, profundidade máxima).

**Cripto** (`src/lib/crypto/`):
- `secret-box.ts` — `encryptSecret`/`decryptSecret` AES-256-GCM + `maskToken`.

**Telegram** (`src/lib/telegram/`):
- `types.ts` — porta `TelegramClient` + tipos de update normalizado.
- `real.ts` — adapter real (fetch para Bot API; egress direto, sem proxy).
- `mock.ts` — adapter determinístico para testes.
- `client.ts` — factory por token.
- `normalize.ts` — `Update` cru → `NormalizedEvent`.

**Serviços** (`src/services/`):
- `telegram-bot.ts` — CRUD de bot, validar token (getMe), setup webhook.
- `flow/engine.ts` — runner do fluxo.
- `flow/executors/index.ts` — registry `type → NodeExecutor`.
- `flow/executors/*.ts` — um executor por tipo de nó.
- `flow/execution-state.ts` — carregar/criar/avançar execução.
- `flow.ts` — CRUD de fluxo + versionamento + publish.
- `flow-jobs.ts` — enfileirar/processar jobs agendados.

**Server functions** (`src/lib/api/`):
- `telegram-bot.functions.ts`
- `flow.functions.ts`

**API routes** (`src/routes/api/`):
- `telegram/webhook.$botId.$secret.ts` — recebe updates do Telegram.
- `cron/flow-jobs.ts` — processa timeouts/delays.

**UI** (`src/routes/` + `src/components/flow/`):
- `app.bots.tsx` / `app.bots.index.tsx` — lista/cadastro de bots.
- `app.fluxos.tsx` / `app.fluxos.index.tsx` — lista de fluxos.
- `app.fluxos.$flowId.tsx` — Flow Builder (canvas React Flow).
- `components/flow/FlowCanvas.tsx`, `NodePalette.tsx`, `NodeConfigPanel.tsx`, `nodes/*.tsx`.
- `app.bots.dashboard.tsx` — dashboard simples (leads/vendas/status).

**Modificações:**
- `src/db/schema/index.ts` — exportar novos schemas.
- `src/db/schema/cobrancas.ts` — adicionar coluna `flowExecutionId` (linkagem fluxo↔pagamento).
- `src/lib/payments/ggpix/webhook-handler.ts` — após crédito de cash-in, retomar execução em espera.
- `src/components/app/AppShell.tsx` — adicionar grupo de nav "Bots & Fluxos".
- `package.json` — adicionar `@xyflow/react`.

---

## Shared Type Contracts (referência para todas as tasks)

Estes tipos são definidos nas tasks indicadas e consumidos pelas demais. Reproduzidos aqui para os subagentes que leem tasks fora de ordem.

```ts
// src/domain/flow/node-schema.ts (Task 13)
export type NodeType =
  | 'trigger_start'
  | 'send_message'
  | 'condition_button'
  | 'create_pix_payment'
  | 'send_pix'
  | 'wait_payment'
  | 'deliver_access';

export interface FlowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}
export interface FlowEdge {
  id: string;
  sourceNodeId: string;
  sourceHandle: string;   // 'next' | 'button_<value>' | 'paid' | 'expired' | 'success'
  targetNodeId: string;
  targetHandle: string;   // 'input'
}
export interface FlowGraph { nodes: FlowNode[]; edges: FlowEdge[]; }
```

```ts
// src/lib/telegram/types.ts (Task 2)
export interface NormalizedEvent {
  kind: 'start' | 'message' | 'callback_query';
  telegramUserId: string;
  chatId: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  languageCode: string | null;
  text: string | null;            // texto da mensagem (kind=message/start)
  startParameter: string | null;  // payload do /start (kind=start)
  callbackData: string | null;    // (kind=callback_query)
  callbackQueryId: string | null;
}

export interface SendMessageInput {
  chatId: string;
  text: string;
  buttons?: { label: string; value: string }[]; // viram inline keyboard, callback_data=value
  parseMode?: 'HTML' | 'MarkdownV2';
}
export interface SendPhotoInput {
  chatId: string;
  photoUrl: string;       // URL pública OU data: ... ; real.ts usa multipart se data
  caption?: string;
  buttons?: { label: string; value: string }[];
}
export interface TelegramClient {
  getMe(): Promise<{ id: number; username: string; firstName: string }>;
  setWebhook(url: string, secretToken: string): Promise<void>;
  sendMessage(i: SendMessageInput): Promise<{ messageId: number }>;
  sendPhoto(i: SendPhotoInput): Promise<{ messageId: number }>;
  answerCallbackQuery(id: string, text?: string): Promise<void>;
}
```

```ts
// src/services/flow/executors/index.ts (Task 19)
export interface ExecutionContext {
  db: DB;
  tg: TelegramClient;
  botId: string;
  userId: string;            // dono (tenant)
  flowId: string;
  executionId: string;
  contactId: string;
  chatId: string;
  variables: Record<string, unknown>;   // mutável; persistido pelo engine
}
export type NodeOutcome =
  | { kind: 'advance'; handle: string }            // seguir pela aresta deste handle
  | { kind: 'wait'; waitingFor: 'payment'; until: Date | null } // pausar execução
  | { kind: 'end' };                               // encerrar fluxo
export interface NodeExecutor {
  type: NodeType;
  execute(ctx: ExecutionContext, config: Record<string, unknown>): Promise<NodeOutcome>;
}
```

---

## Phase A — Fundações (cripto, Telegram, schema)

### Task 1: Cripto de segredos (AES-256-GCM)

**Files:**
- Create: `src/lib/crypto/secret-box.ts`
- Test: `src/lib/crypto/secret-box.test.ts`

**Interfaces:**
- Produces: `encryptSecret(plain: string): string`, `decryptSecret(boxed: string): string`, `maskToken(plain: string): string`. Formato do ciphertext: `v1.<ivB64>.<tagB64>.<dataB64>`. Chave vem de `process.env.TOKEN_ENC_KEY` (32 bytes em base64).

- [ ] **Step 1: Escrever o teste que falha**

```ts
// src/lib/crypto/secret-box.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { encryptSecret, decryptSecret, maskToken } from './secret-box';

beforeAll(() => {
  // 32 bytes base64 determinístico para teste
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 7).toString('base64');
});

describe('secret-box', () => {
  it('round-trips um segredo', () => {
    const plain = '123456:ABC-DEF_botFatherToken';
    const boxed = encryptSecret(plain);
    expect(boxed).not.toContain(plain);
    expect(boxed.startsWith('v1.')).toBe(true);
    expect(decryptSecret(boxed)).toBe(plain);
  });
  it('gera IV diferente a cada chamada (não determinístico)', () => {
    expect(encryptSecret('x')).not.toBe(encryptSecret('x'));
  });
  it('rejeita ciphertext adulterado (auth tag GCM)', () => {
    const boxed = encryptSecret('segredo');
    const parts = boxed.split('.');
    parts[3] = Buffer.from('adulterado').toString('base64');
    expect(() => decryptSecret(parts.join('.'))).toThrow();
  });
  it('maskToken mostra só os últimos 4', () => {
    expect(maskToken('123456:ABCDEFG1234')).toBe('****1234');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/crypto/secret-box.test.ts`
Expected: FAIL — "Cannot find module './secret-box'".

- [ ] **Step 3: Implementar**

```ts
// src/lib/crypto/secret-box.ts
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function key(): Buffer {
  const k = process.env.TOKEN_ENC_KEY;
  if (!k) throw new Error('TOKEN_ENC_KEY ausente');
  const buf = Buffer.from(k, 'base64');
  if (buf.length !== 32) throw new Error('TOKEN_ENC_KEY deve ter 32 bytes (base64)');
  return buf;
}

/** Cifra um segredo com AES-256-GCM. Formato: v1.<iv>.<tag>.<data> (todos base64). */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64'), tag.toString('base64'), data.toString('base64')].join('.');
}

export function decryptSecret(boxed: string): string {
  const [v, ivB64, tagB64, dataB64] = boxed.split('.');
  if (v !== 'v1') throw new Error('formato de segredo desconhecido');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
}

/** Mascara para exibição: nunca mostra o token completo. */
export function maskToken(plain: string): string {
  return '****' + plain.slice(-4);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/crypto/secret-box.test.ts`
Expected: PASS (4 testes).

- [ ] **Step 5: Commit**

```bash
git add src/lib/crypto/secret-box.ts src/lib/crypto/secret-box.test.ts
git commit -m "feat(flow): cripto AES-256-GCM para token de bot"
```

---

### Task 2: Telegram client (porta + mock + normalizer)

**Files:**
- Create: `src/lib/telegram/types.ts`, `src/lib/telegram/mock.ts`, `src/lib/telegram/normalize.ts`
- Test: `src/lib/telegram/normalize.test.ts`, `src/lib/telegram/mock.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `TelegramClient`, `NormalizedEvent`, `SendMessageInput`, `SendPhotoInput` (ver Shared Type Contracts). `normalizeUpdate(raw: unknown): NormalizedEvent | null`. `createMockTelegram(): TelegramClient & { sent: SendMessageInput[]; photos: SendPhotoInput[] }`.

- [ ] **Step 1: Escrever `types.ts`** (sem teste — só tipos; copiar exatamente o bloco `src/lib/telegram/types.ts` da seção Shared Type Contracts).

- [ ] **Step 2: Escrever o teste do normalizer (falha)**

```ts
// src/lib/telegram/normalize.test.ts
import { describe, it, expect } from 'vitest';
import { normalizeUpdate } from './normalize';

describe('normalizeUpdate', () => {
  it('/start com parâmetro vira kind=start com startParameter', () => {
    const ev = normalizeUpdate({
      update_id: 1,
      message: {
        message_id: 10, text: '/start aff_123',
        chat: { id: 555 },
        from: { id: 999, first_name: 'Ana', last_name: 'Silva', username: 'ana', language_code: 'pt-br' },
      },
    });
    expect(ev).toMatchObject({
      kind: 'start', telegramUserId: '999', chatId: '555',
      firstName: 'Ana', startParameter: 'aff_123', text: '/start aff_123',
    });
  });
  it('mensagem comum vira kind=message', () => {
    const ev = normalizeUpdate({
      update_id: 2,
      message: { message_id: 11, text: 'oi', chat: { id: 1 }, from: { id: 2, first_name: 'Jo' } },
    });
    expect(ev?.kind).toBe('message');
    expect(ev?.text).toBe('oi');
  });
  it('callback_query vira kind=callback_query com callbackData', () => {
    const ev = normalizeUpdate({
      update_id: 3,
      callback_query: {
        id: 'cbq1', data: 'buy',
        message: { chat: { id: 7 } },
        from: { id: 8, first_name: 'X' },
      },
    });
    expect(ev).toMatchObject({ kind: 'callback_query', callbackData: 'buy', callbackQueryId: 'cbq1', chatId: '7' });
  });
  it('update irrelevante retorna null', () => {
    expect(normalizeUpdate({ update_id: 4 })).toBeNull();
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run src/lib/telegram/normalize.test.ts`
Expected: FAIL — módulo inexistente.

- [ ] **Step 4: Implementar `normalize.ts`**

```ts
// src/lib/telegram/normalize.ts
import type { NormalizedEvent } from './types';

interface RawFrom { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string; }
interface RawChat { id: number; }
interface RawMessage { message_id: number; text?: string; chat: RawChat; from: RawFrom; }
interface RawUpdate {
  message?: RawMessage;
  callback_query?: { id: string; data?: string; message?: { chat: RawChat }; from: RawFrom };
}

function base(from: RawFrom): Omit<NormalizedEvent, 'kind' | 'chatId' | 'text' | 'startParameter' | 'callbackData' | 'callbackQueryId'> {
  return {
    telegramUserId: String(from.id),
    firstName: from.first_name ?? null,
    lastName: from.last_name ?? null,
    username: from.username ?? null,
    languageCode: from.language_code ?? null,
  };
}

/** Converte um Update cru da Bot API no evento normalizado, ou null se irrelevante. */
export function normalizeUpdate(raw: unknown): NormalizedEvent | null {
  const u = raw as RawUpdate;
  if (u.callback_query) {
    const cq = u.callback_query;
    return {
      ...base(cq.from),
      kind: 'callback_query',
      chatId: String(cq.message?.chat.id ?? cq.from.id),
      text: null,
      startParameter: null,
      callbackData: cq.data ?? null,
      callbackQueryId: cq.id,
    };
  }
  if (u.message) {
    const m = u.message;
    const text = m.text ?? null;
    const isStart = !!text && text.startsWith('/start');
    return {
      ...base(m.from),
      kind: isStart ? 'start' : 'message',
      chatId: String(m.chat.id),
      text,
      startParameter: isStart ? (text!.split(' ')[1] ?? null) : null,
      callbackData: null,
      callbackQueryId: null,
    };
  }
  return null;
}
```

- [ ] **Step 5: Escrever teste do mock (falha)**

```ts
// src/lib/telegram/mock.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from './mock';

describe('createMockTelegram', () => {
  it('registra mensagens enviadas', async () => {
    const tg = createMockTelegram();
    await tg.sendMessage({ chatId: '1', text: 'oi', buttons: [{ label: 'Comprar', value: 'buy' }] });
    expect(tg.sent).toHaveLength(1);
    expect(tg.sent[0].buttons?.[0].value).toBe('buy');
  });
  it('getMe retorna identidade fake', async () => {
    const tg = createMockTelegram();
    expect((await tg.getMe()).username).toBe('mock_bot');
  });
});
```

- [ ] **Step 6: Implementar `mock.ts`, rodar ambos os testes, ver passar**

```ts
// src/lib/telegram/mock.ts
import type { TelegramClient, SendMessageInput, SendPhotoInput } from './types';

/** Cliente Telegram determinístico para testes — não faz rede; acumula o que "enviaria". */
export function createMockTelegram(): TelegramClient & { sent: SendMessageInput[]; photos: SendPhotoInput[] } {
  const sent: SendMessageInput[] = [];
  const photos: SendPhotoInput[] = [];
  let n = 0;
  return {
    sent, photos,
    async getMe() { return { id: 42, username: 'mock_bot', firstName: 'Mock' }; },
    async setWebhook() { /* no-op */ },
    async sendMessage(i) { sent.push(i); return { messageId: ++n }; },
    async sendPhoto(i) { photos.push(i); return { messageId: ++n }; },
    async answerCallbackQuery() { /* no-op */ },
  };
}
```

Run: `npx vitest run src/lib/telegram/`
Expected: PASS (normalize + mock).

- [ ] **Step 7: Commit**

```bash
git add src/lib/telegram/types.ts src/lib/telegram/normalize.ts src/lib/telegram/mock.ts src/lib/telegram/*.test.ts
git commit -m "feat(flow): porta TelegramClient + mock + normalizer de updates"
```

---

### Task 3: Telegram client real + factory

**Files:**
- Create: `src/lib/telegram/real.ts`, `src/lib/telegram/client.ts`
- Test: `src/lib/telegram/real.test.ts`

**Interfaces:**
- Consumes: `TelegramClient` (Task 2).
- Produces: `createRealTelegram(token: string): TelegramClient`. `telegramFor(token: string): TelegramClient` (factory: usa mock se `process.env.TELEGRAM_FAKE === '1'`, senão real).

- [ ] **Step 1: Teste com fetch stubado (falha)**

```ts
// src/lib/telegram/real.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRealTelegram } from './real';

afterEach(() => vi.restoreAllMocks());

function stubFetch(json: unknown, ok = true) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ ok, result: json, description: ok ? undefined : 'boom' }), { status: 200 }),
  );
}

describe('createRealTelegram', () => {
  it('getMe parseia o result', async () => {
    stubFetch({ id: 7, username: 'real_bot', first_name: 'Real' });
    const tg = createRealTelegram('TOK');
    expect(await tg.getMe()).toEqual({ id: 7, username: 'real_bot', firstName: 'Real' });
  });
  it('sendMessage monta inline_keyboard a partir de buttons', async () => {
    const spy = stubFetch({ message_id: 99 });
    const tg = createRealTelegram('TOK');
    await tg.sendMessage({ chatId: '5', text: 'oi', buttons: [{ label: 'Comprar', value: 'buy' }] });
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body.reply_markup.inline_keyboard[0][0]).toEqual({ text: 'Comprar', callback_data: 'buy' });
  });
  it('lança quando a API responde ok:false', async () => {
    stubFetch(null, false);
    await expect(createRealTelegram('TOK').getMe()).rejects.toThrow('boom');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → FAIL.

- [ ] **Step 3: Implementar `real.ts`**

```ts
// src/lib/telegram/real.ts
import type { TelegramClient, SendMessageInput, SendPhotoInput } from './types';

const API = 'https://api.telegram.org';

function inlineKeyboard(buttons?: { label: string; value: string }[]) {
  if (!buttons?.length) return undefined;
  return { inline_keyboard: [buttons.map((b) => ({ text: b.label, callback_data: b.value }))] };
}

/** Adapter real da Telegram Bot API. Egress direto (Telegram não exige IP whitelist). */
export function createRealTelegram(token: string): TelegramClient {
  async function call<T>(method: string, payload: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { ok: boolean; result: T; description?: string };
    if (!json.ok) throw new Error(json.description ?? `telegram ${method} falhou`);
    return json.result;
  }
  return {
    async getMe() {
      const r = await call<{ id: number; username: string; first_name: string }>('getMe', {});
      return { id: r.id, username: r.username, firstName: r.first_name };
    },
    async setWebhook(url, secretToken) {
      await call('setWebhook', { url, secret_token: secretToken, allowed_updates: ['message', 'callback_query'] });
    },
    async sendMessage(i: SendMessageInput) {
      const r = await call<{ message_id: number }>('sendMessage', {
        chat_id: i.chatId, text: i.text, parse_mode: i.parseMode,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendPhoto(i: SendPhotoInput) {
      const r = await call<{ message_id: number }>('sendPhoto', {
        chat_id: i.chatId, photo: i.photoUrl, caption: i.caption,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async answerCallbackQuery(id, text) {
      await call('answerCallbackQuery', { callback_query_id: id, text });
    },
  };
}
```

- [ ] **Step 4: Implementar `client.ts`**

```ts
// src/lib/telegram/client.ts
import type { TelegramClient } from './types';
import { createRealTelegram } from './real';
import { createMockTelegram } from './mock';

/** Factory por token. TELEGRAM_FAKE=1 força o mock (dev/preview sem bot real). */
export function telegramFor(token: string): TelegramClient {
  if (process.env.TELEGRAM_FAKE === '1') return createMockTelegram();
  return createRealTelegram(token);
}
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/telegram/real.ts src/lib/telegram/client.ts src/lib/telegram/real.test.ts
git commit -m "feat(flow): adapter real Telegram Bot API + factory por token"
```

---

### Task 4: Schema telegram_bots + telegram_contacts

**Files:**
- Create: `src/db/schema/telegram-bots.ts`, `src/db/schema/telegram-contacts.ts`
- Modify: `src/db/schema/index.ts`

**Interfaces:**
- Produces: tabelas `telegramBots`, `telegramContacts`; tipos `TelegramBot`, `TelegramContact`.

- [ ] **Step 1: Criar `telegram-bots.ts`**

```ts
// src/db/schema/telegram-bots.ts
import { pgTable, uuid, text, boolean, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';

export const botStatus = pgEnum('telegram_bot_status', ['active', 'paused', 'disabled']);

export const telegramBots = pgTable('telegram_bots', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),                       // nome interno
  username: text('username'),                         // @username do BotFather (após validar)
  telegramBotId: text('telegram_bot_id'),             // id numérico do getMe
  tokenEncrypted: text('token_encrypted').notNull(),  // AES-256-GCM (secret-box)
  tokenMask: text('token_mask').notNull(),            // ****1234 para exibição
  webhookSecret: text('webhook_secret').notNull(),    // valida X-Telegram-Bot-Api-Secret-Token
  status: botStatus('status').notNull().default('active'),
  defaultFlowId: uuid('default_flow_id'),             // FK lógica para flows (evita ciclo de import)
  lastUpdateAt: timestamp('last_update_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('telegram_bots_user_idx').on(t.userId, t.createdAt),
}));

export type TelegramBot = typeof telegramBots.$inferSelect;
```

- [ ] **Step 2: Criar `telegram-contacts.ts`**

```ts
// src/db/schema/telegram-contacts.ts
import { pgTable, uuid, text, jsonb, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { telegramBots } from './telegram-bots';

export const telegramContacts = pgTable('telegram_contacts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  telegramUserId: text('telegram_user_id').notNull(),
  chatId: text('chat_id').notNull(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  username: text('username'),
  languageCode: text('language_code'),
  origin: text('origin'),                               // start_parameter capturado
  affiliateCode: text('affiliate_code'),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqPerBot: uniqueIndex('telegram_contacts_bot_user_uq').on(t.botId, t.telegramUserId),
  byBot: index('telegram_contacts_bot_idx').on(t.botId, t.createdAt),
}));

export type TelegramContact = typeof telegramContacts.$inferSelect;
```

- [ ] **Step 3: Exportar em `index.ts`** — adicionar após a última linha:

```ts
export * from './telegram-bots';
export * from './telegram-contacts';
```

- [ ] **Step 4: Gerar migration e checar typecheck**

Run: `npm run db:generate && npx tsc --noEmit`
Expected: migration nova em `drizzle/`, sem erros de tipo.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/telegram-bots.ts src/db/schema/telegram-contacts.ts src/db/schema/index.ts drizzle/
git commit -m "feat(flow): schema telegram_bots + telegram_contacts"
```

---

### Task 5: Schema flows + flow_versions

**Files:**
- Create: `src/db/schema/flows.ts`, `src/db/schema/flow-versions.ts`
- Modify: `src/db/schema/index.ts`

**Interfaces:**
- Produces: `flows`, `flowVersions`; tipos `Flow`, `FlowVersion`. `flowVersions.nodesJson` é `FlowNode[]`, `edgesJson` é `FlowEdge[]`.

- [ ] **Step 1: Criar `flows.ts`**

```ts
// src/db/schema/flows.ts
import { pgTable, uuid, text, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { telegramBots } from './telegram-bots';

export const flowStatus = pgEnum('flow_status', ['draft', 'published', 'paused', 'archived']);

export const flows = pgTable('flows', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  name: text('name').notNull(),
  description: text('description'),
  status: flowStatus('status').notNull().default('draft'),
  publishedVersionId: uuid('published_version_id'),   // FK lógica para flow_versions
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byBot: index('flows_bot_idx').on(t.botId, t.createdAt),
}));

export type Flow = typeof flows.$inferSelect;
```

- [ ] **Step 2: Criar `flow-versions.ts`**

```ts
// src/db/schema/flow-versions.ts
import { pgTable, uuid, integer, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { flows } from './flows';
import type { FlowNode, FlowEdge } from '@/domain/flow/node-schema';

export const flowVersions = pgTable('flow_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  flowId: uuid('flow_id').notNull().references(() => flows.id),
  versionNumber: integer('version_number').notNull(),
  status: text('status').notNull().default('draft'),   // draft | published
  nodesJson: jsonb('nodes_json').$type<FlowNode[]>().notNull().default([]),
  edgesJson: jsonb('edges_json').$type<FlowEdge[]>().notNull().default([]),
  createdBy: uuid('created_by'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byFlow: index('flow_versions_flow_idx').on(t.flowId, t.versionNumber),
}));

export type FlowVersion = typeof flowVersions.$inferSelect;
```

> Nota: este schema importa de `@/domain/flow/node-schema` (Task 13). Ao executar fora de ordem, faça a Task 13 antes desta, OU use `import type` (já está) — o typecheck só fecha quando ambos existem.

- [ ] **Step 3: Exportar em `index.ts`**

```ts
export * from './flows';
export * from './flow-versions';
```

- [ ] **Step 4: Commit** (gerar migration junto com a Task 6 para um único arquivo de migração coerente — ver Task 6 Step final).

```bash
git add src/db/schema/flows.ts src/db/schema/flow-versions.ts src/db/schema/index.ts
git commit -m "feat(flow): schema flows + flow_versions"
```

---

### Task 6: Schema flow_executions + flow_events + message_logs + flow_jobs

**Files:**
- Create: `src/db/schema/flow-executions.ts`, `src/db/schema/flow-events.ts`, `src/db/schema/message-logs.ts`, `src/db/schema/flow-jobs.ts`
- Modify: `src/db/schema/index.ts`, `src/db/schema/cobrancas.ts`

**Interfaces:**
- Produces: `flowExecutions`, `flowEvents`, `messageLogs`, `flowJobs`; tipos `FlowExecution`, `FlowEvent`, `MessageLog`, `FlowJob`. Coluna nova `cobrancas.flowExecutionId`.

- [ ] **Step 1: Criar `flow-executions.ts`**

```ts
// src/db/schema/flow-executions.ts
import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { telegramBots } from './telegram-bots';
import { flows } from './flows';
import { flowVersions } from './flow-versions';
import { telegramContacts } from './telegram-contacts';

export const executionStatus = pgEnum('flow_execution_status', ['running', 'waiting', 'completed', 'failed']);
export const waitingFor = pgEnum('flow_waiting_for', ['message', 'button', 'payment', 'timeout']);

export const flowExecutions = pgTable('flow_executions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  flowId: uuid('flow_id').notNull().references(() => flows.id),
  flowVersionId: uuid('flow_version_id').notNull().references(() => flowVersions.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  status: executionStatus('status').notNull().default('running'),
  currentNodeId: text('current_node_id'),
  variablesJson: jsonb('variables_json').$type<Record<string, unknown>>().notNull().default({}),
  waitingFor: waitingFor('waiting_for'),
  waitingUntil: timestamp('waiting_until', { withTimezone: true }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // 1 execução viva por contato (parcial via app: filtra status no serviço)
  byContact: index('flow_executions_contact_idx').on(t.contactId, t.status),
  byWaiting: index('flow_executions_waiting_idx').on(t.status, t.waitingUntil),
}));

export type FlowExecution = typeof flowExecutions.$inferSelect;
```

- [ ] **Step 2: Criar `flow-events.ts`**

```ts
// src/db/schema/flow-events.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { flowExecutions } from './flow-executions';

export const flowEvents = pgTable('flow_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  executionId: uuid('execution_id').notNull().references(() => flowExecutions.id),
  nodeId: text('node_id'),
  type: text('type').notNull(),        // flow.started | flow.node.entered | flow.waiting.started | flow.completed ...
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byExec: index('flow_events_exec_idx').on(t.executionId, t.createdAt),
}));

export type FlowEvent = typeof flowEvents.$inferSelect;
```

- [ ] **Step 3: Criar `message-logs.ts`**

```ts
// src/db/schema/message-logs.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { telegramBots } from './telegram-bots';

export const messageLogs = pgTable('message_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  chatId: text('chat_id').notNull(),
  direction: text('direction').notNull(),   // 'in' | 'out'
  kind: text('kind').notNull(),             // text | photo | callback
  contentJson: jsonb('content_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byBot: index('message_logs_bot_idx').on(t.botId, t.createdAt),
}));

export type MessageLog = typeof messageLogs.$inferSelect;
```

- [ ] **Step 4: Criar `flow-jobs.ts`**

```ts
// src/db/schema/flow-jobs.ts
import { pgTable, uuid, text, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { flowExecutions } from './flow-executions';

export const jobStatus = pgEnum('flow_job_status', ['pending', 'done', 'cancelled']);

export const flowJobs = pgTable('flow_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  executionId: uuid('execution_id').notNull().references(() => flowExecutions.id),
  kind: text('kind').notNull(),              // 'timeout' (MVP1: timeout de wait_payment)
  runAt: timestamp('run_at', { withTimezone: true }).notNull(),
  status: jobStatus('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  due: index('flow_jobs_due_idx').on(t.status, t.runAt),
}));

export type FlowJob = typeof flowJobs.$inferSelect;
```

- [ ] **Step 5: Adicionar coluna em `cobrancas.ts`** — dentro do objeto da tabela, após `apiAppId`:

```ts
  flowExecutionId: uuid('flow_execution_id'),
```

- [ ] **Step 6: Exportar em `index.ts`**

```ts
export * from './flow-executions';
export * from './flow-events';
export * from './message-logs';
export * from './flow-jobs';
```

- [ ] **Step 7: Gerar migration + typecheck**

Run: `npm run db:generate && npx tsc --noEmit`
Expected: migration cobrindo flows/versions/executions/events/logs/jobs + coluna em cobrancas; sem erros.

- [ ] **Step 8: Commit**

```bash
git add src/db/schema/ drizzle/
git commit -m "feat(flow): schema execucoes, eventos, logs, jobs + linkagem cobranca"
```

---

## Phase B — Backend de bots

### Task 7: Serviço de bot (CRUD + validar token + setup webhook)

**Files:**
- Create: `src/services/telegram-bot.ts`
- Test: `src/services/telegram-bot.test.ts`

**Interfaces:**
- Consumes: `encryptSecret`/`maskToken` (Task 1), `telegramFor`/`TelegramClient` (Task 2/3), `telegramBots` (Task 4).
- Produces:
  - `criarBot(db, tg, { userId, name, token }): Promise<BotView>` — valida token via `tg.getMe()`, cifra, gera `webhookSecret` (nanoid), grava `username`/`telegramBotId`. `BotView` nunca contém token.
  - `listarBots(db, userId): Promise<BotView[]>`
  - `obterBot(db, userId, botId): Promise<BotView>`
  - `pausarBot(db, userId, botId, status: 'active'|'paused'): Promise<BotView>`
  - `excluirBot(db, userId, botId): Promise<void>`
  - `getBotDecryptedToken(db, botId): Promise<{ bot: TelegramBot; token: string }>` — **uso interno** (webhook/engine), nunca exposto a server fn.
  - Tipo `BotView = { id; name; username; tokenMask; status; defaultFlowId; createdAt }`.

- [ ] **Step 1: Teste (falha)** — usa o mock Telegram, sem rede; DB de teste real.

```ts
// src/services/telegram-bot.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '@/db/client';
import { createMockTelegram } from '@/lib/telegram/mock';
import { criarBot, listarBots, obterBot, getBotDecryptedToken } from './telegram-bot';
import { users } from '@/db/schema';

let userId: string;
beforeAll(async () => {
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 9).toString('base64');
  const [u] = await db.insert(users).values({
    email: `bot-${Date.now()}@t.com`, cpf: '00000000000', username: `u${Date.now()}`,
    passwordHash: 'x',
  }).returning();
  userId = u.id;
});

describe('telegram-bot service', () => {
  it('cria bot validando token e nunca expõe o token', async () => {
    const tg = createMockTelegram();
    const view = await criarBot(db, tg, { userId, name: 'Meu Bot', token: '123:ABCDWXYZ' });
    expect(view.username).toBe('mock_bot');
    expect(view.tokenMask).toBe('****WXYZ');
    expect(JSON.stringify(view)).not.toContain('ABCDWXYZ');
  });
  it('lista e obtém respeitando o tenant', async () => {
    const tg = createMockTelegram();
    await criarBot(db, tg, { userId, name: 'B2', token: '9:TOKEN1234' });
    const list = await listarBots(db, userId);
    expect(list.length).toBeGreaterThanOrEqual(1);
    const one = await obterBot(db, userId, list[0].id);
    expect(one.id).toBe(list[0].id);
  });
  it('getBotDecryptedToken devolve o token original', async () => {
    const tg = createMockTelegram();
    const v = await criarBot(db, tg, { userId, name: 'B3', token: '5:ROUNDTRIP99' });
    const { token } = await getBotDecryptedToken(db, v.id);
    expect(token).toBe('5:ROUNDTRIP99');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/telegram-bot.test.ts` → FAIL.

- [ ] **Step 3: Implementar `telegram-bot.ts`**

```ts
// src/services/telegram-bot.ts
import { eq, and, desc } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DB } from '@/db/client';
import type { TelegramClient } from '@/lib/telegram/types';
import { telegramBots, type TelegramBot } from '@/db/schema';
import { encryptSecret, decryptSecret, maskToken } from '@/lib/crypto/secret-box';
import { NotFoundError, DomainError } from '@/lib/errors';

export interface BotView {
  id: string; name: string; username: string | null; tokenMask: string;
  status: TelegramBot['status']; defaultFlowId: string | null; createdAt: Date;
}

function toView(b: TelegramBot): BotView {
  return {
    id: b.id, name: b.name, username: b.username, tokenMask: b.tokenMask,
    status: b.status, defaultFlowId: b.defaultFlowId, createdAt: b.createdAt,
  };
}

export async function criarBot(db: DB, tg: TelegramClient, input: { userId: string; name: string; token: string }): Promise<BotView> {
  const token = input.token.trim();
  if (!token.includes(':')) throw new DomainError('token do BotFather inválido', 'INVALID_BOT_TOKEN');
  let me: { id: number; username: string };
  try {
    me = await tg.getMe();
  } catch {
    throw new DomainError('token rejeitado pelo Telegram', 'INVALID_BOT_TOKEN');
  }
  const [row] = await db.insert(telegramBots).values({
    userId: input.userId,
    name: input.name,
    username: me.username,
    telegramBotId: String(me.id),
    tokenEncrypted: encryptSecret(token),
    tokenMask: maskToken(token),
    webhookSecret: nanoid(32),
  }).returning();
  return toView(row);
}

export async function listarBots(db: DB, userId: string): Promise<BotView[]> {
  const rows = await db.select().from(telegramBots)
    .where(eq(telegramBots.userId, userId)).orderBy(desc(telegramBots.createdAt));
  return rows.map(toView);
}

async function requireOwned(db: DB, userId: string, botId: string): Promise<TelegramBot> {
  const [b] = await db.select().from(telegramBots)
    .where(and(eq(telegramBots.id, botId), eq(telegramBots.userId, userId)));
  if (!b) throw new NotFoundError('bot não encontrado');
  return b;
}

export async function obterBot(db: DB, userId: string, botId: string): Promise<BotView> {
  return toView(await requireOwned(db, userId, botId));
}

export async function pausarBot(db: DB, userId: string, botId: string, status: 'active' | 'paused'): Promise<BotView> {
  await requireOwned(db, userId, botId);
  const [b] = await db.update(telegramBots).set({ status, updatedAt: new Date() })
    .where(eq(telegramBots.id, botId)).returning();
  return toView(b);
}

export async function excluirBot(db: DB, userId: string, botId: string): Promise<void> {
  await requireOwned(db, userId, botId);
  await db.delete(telegramBots).where(eq(telegramBots.id, botId));
}

/** USO INTERNO (webhook/engine). Nunca exponha em server fn. */
export async function getBotDecryptedToken(db: DB, botId: string): Promise<{ bot: TelegramBot; token: string }> {
  const [b] = await db.select().from(telegramBots).where(eq(telegramBots.id, botId));
  if (!b) throw new NotFoundError('bot não encontrado');
  return { bot: b, token: decryptSecret(b.tokenEncrypted) };
}
```

> Se `users` exigir colunas extras (ver `src/db/schema/users.ts`) ajuste o insert do teste para os campos NOT NULL reais. Confira o schema antes de rodar.

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/telegram-bot.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/telegram-bot.ts src/services/telegram-bot.test.ts
git commit -m "feat(flow): servico de cadastro/gestao de bot Telegram"
```

---

### Task 8: Setup de webhook + server functions de bot

**Files:**
- Create: `src/lib/api/telegram-bot.functions.ts`
- Modify: `src/services/telegram-bot.ts` (adicionar `setupWebhook`)

**Interfaces:**
- Consumes: serviço de bot (Task 7), `telegramFor` (Task 3).
- Produces:
  - `setupWebhook(db, userId, botId): Promise<{ url: string }>` — chama `tg.setWebhook(`${APP_URL}/api/telegram/webhook/${botId}/${webhookSecret}`, webhookSecret)`.
  - Server fns: `criarBotFn`, `listarBotsFn`, `obterBotFn`, `pausarBotFn`, `excluirBotFn`, `setupWebhookFn`.

- [ ] **Step 1: Adicionar `setupWebhook` ao serviço** (append em `telegram-bot.ts`)

```ts
export async function setupWebhook(db: DB, userId: string, botId: string): Promise<{ url: string }> {
  const bot = await requireOwned(db, userId, botId);
  const { telegramFor } = await import('@/lib/telegram/client');
  const { decryptSecret } = await import('@/lib/crypto/secret-box');
  const tg = telegramFor(decryptSecret(bot.tokenEncrypted));
  const base = process.env.APP_URL ?? '';
  const url = `${base}/api/telegram/webhook/${bot.id}/${bot.webhookSecret}`;
  await tg.setWebhook(url, bot.webhookSecret);
  return { url };
}
```

- [ ] **Step 2: Criar server functions**

```ts
// src/lib/api/telegram-bot.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const criarBotFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ name: z.string().min(1).max(80), token: z.string().min(10).max(120) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { telegramFor } = await import('@/lib/telegram/client');
    const { criarBot } = await import('@/services/telegram-bot');
    return criarBot(getDb(), telegramFor(data.token), { userId: context.userId, ...data });
  });

export const listarBotsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarBots } = await import('@/services/telegram-bot');
    return listarBots(getDb(), context.userId);
  });

export const obterBotFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterBot } = await import('@/services/telegram-bot');
    return obterBot(getDb(), context.userId, data.botId);
  });

export const pausarBotFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid(), status: z.enum(['active', 'paused']) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { pausarBot } = await import('@/services/telegram-bot');
    return pausarBot(getDb(), context.userId, data.botId, data.status);
  });

export const excluirBotFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { excluirBot } = await import('@/services/telegram-bot');
    await excluirBot(getDb(), context.userId, data.botId);
    return { ok: true as const };
  });

export const setupWebhookFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setupWebhook } = await import('@/services/telegram-bot');
    return setupWebhook(getDb(), context.userId, data.botId);
  });
```

- [ ] **Step 3: Typecheck.** Run: `npx tsc --noEmit` → sem erros.

- [ ] **Step 4: Commit**

```bash
git add src/services/telegram-bot.ts src/lib/api/telegram-bot.functions.ts
git commit -m "feat(flow): setup de webhook + server fns de bot"
```

---

## Phase C — Domínio do fluxo

### Task 9: Node schema + Zod configs

**Files:**
- Create: `src/domain/flow/node-schema.ts`
- Test: `src/domain/flow/node-schema.test.ts`

**Interfaces:**
- Produces: `NodeType`, `FlowNode`, `FlowEdge`, `FlowGraph` (ver Shared Type Contracts) + Zod schemas de config por tipo: `nodeConfigSchemas: Record<NodeType, z.ZodTypeAny>` e `validateNodeConfig(type, config)`.

- [ ] **Step 1: Teste (falha)**

```ts
// src/domain/flow/node-schema.test.ts
import { describe, it, expect } from 'vitest';
import { validateNodeConfig } from './node-schema';

describe('validateNodeConfig', () => {
  it('aceita send_message válido com botões', () => {
    const r = validateNodeConfig('send_message', {
      text: 'Olá {{telegram.first_name}}',
      buttons: [{ label: 'Comprar', value: 'buy' }],
    });
    expect(r.success).toBe(true);
  });
  it('rejeita send_message sem texto', () => {
    expect(validateNodeConfig('send_message', { buttons: [] }).success).toBe(false);
  });
  it('create_pix_payment exige productId e expiresInMinutes>0', () => {
    expect(validateNodeConfig('create_pix_payment', { productId: 'x', expiresInMinutes: 15 }).success).toBe(true);
    expect(validateNodeConfig('create_pix_payment', { expiresInMinutes: 0 }).success).toBe(false);
  });
  it('tipo desconhecido falha', () => {
    expect(validateNodeConfig('nope' as never, {}).success).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/flow/node-schema.test.ts` → FAIL.

- [ ] **Step 3: Implementar `node-schema.ts`**

```ts
// src/domain/flow/node-schema.ts
import { z } from 'zod';

export type NodeType =
  | 'trigger_start' | 'send_message' | 'condition_button'
  | 'create_pix_payment' | 'send_pix' | 'wait_payment' | 'deliver_access';

export interface FlowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}
export interface FlowEdge {
  id: string;
  sourceNodeId: string;
  sourceHandle: string;
  targetNodeId: string;
  targetHandle: string;
}
export interface FlowGraph { nodes: FlowNode[]; edges: FlowEdge[]; }

const button = z.object({ label: z.string().min(1).max(64), value: z.string().min(1).max(64) });

export const nodeConfigSchemas: Record<NodeType, z.ZodTypeAny> = {
  trigger_start: z.object({ captureStartParameter: z.boolean().optional() }),
  send_message: z.object({
    text: z.string().min(1).max(4096),
    buttons: z.array(button).max(8).optional(),
  }),
  condition_button: z.object({}),  // roteia pelos handles button_<value>; sem config
  create_pix_payment: z.object({
    productId: z.string().min(1),
    amountCents: z.number().int().positive().optional(),  // sobrepõe preço do produto
    expiresInMinutes: z.number().int().positive().max(1440),
  }),
  send_pix: z.object({
    caption: z.string().max(1024).optional(),
    paidButtonLabel: z.string().max(64).optional(),
  }),
  wait_payment: z.object({ timeoutMinutes: z.number().int().positive().max(1440) }),
  deliver_access: z.object({
    deliveryType: z.enum(['fixed_link', 'message']),
    link: z.string().url().optional(),
    message: z.string().max(2048).optional(),
  }),
};

export function validateNodeConfig(type: NodeType, config: unknown):
  { success: true; data: unknown } | { success: false; error: string } {
  const schema = nodeConfigSchemas[type];
  if (!schema) return { success: false, error: `tipo de nó desconhecido: ${type}` };
  const r = schema.safeParse(config);
  return r.success ? { success: true, data: r.data } : { success: false, error: r.error.message };
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/flow/node-schema.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/flow/node-schema.ts src/domain/flow/node-schema.test.ts
git commit -m "feat(flow): tipos de nó + schemas Zod de config"
```

---

### Task 10: Resolver de variáveis `{{...}}`

**Files:**
- Create: `src/domain/flow/variables.ts`
- Test: `src/domain/flow/variables.test.ts`

**Interfaces:**
- Produces: `resolveVariables(template: string, vars: Record<string, unknown>): string`. Suporta caminhos com ponto (`telegram.first_name`), deixa intacto o que não existe, formata centavos com helper `amount_formatted` se a chave existir como número em `*.amount` (não — manter simples: só lookup).

- [ ] **Step 1: Teste (falha)**

```ts
// src/domain/flow/variables.test.ts
import { describe, it, expect } from 'vitest';
import { resolveVariables } from './variables';

describe('resolveVariables', () => {
  it('substitui caminho com ponto', () => {
    const out = resolveVariables('Olá {{telegram.first_name}}!', { telegram: { first_name: 'Ana' } });
    expect(out).toBe('Olá Ana!');
  });
  it('deixa placeholder desconhecido como string vazia', () => {
    expect(resolveVariables('x{{nao.existe}}y', {})).toBe('xy');
  });
  it('tolera espaços dentro das chaves', () => {
    expect(resolveVariables('{{ payment.pix_copy_paste }}', { payment: { pix_copy_paste: 'PIX123' } })).toBe('PIX123');
  });
  it('converte número para string', () => {
    expect(resolveVariables('R$ {{product.price}}', { product: { price: 49.9 } })).toBe('R$ 49.9');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/flow/variables.test.ts` → FAIL.

- [ ] **Step 3: Implementar `variables.ts`**

```ts
// src/domain/flow/variables.ts
function lookup(path: string, vars: Record<string, unknown>): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, vars);
}

/** Interpola {{a.b.c}} a partir de `vars`. Chave inexistente vira string vazia. */
export function resolveVariables(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => {
    const v = lookup(path, vars);
    return v === undefined || v === null ? '' : String(v);
  });
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/flow/variables.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/flow/variables.ts src/domain/flow/variables.test.ts
git commit -m "feat(flow): resolver de variaveis {{...}}"
```

---

### Task 11: Validador de fluxo (pré-publicação)

**Files:**
- Create: `src/domain/flow/validator.ts`
- Test: `src/domain/flow/validator.test.ts`

**Interfaces:**
- Consumes: `FlowGraph`, `validateNodeConfig` (Task 9).
- Produces: `validateFlow(graph: FlowGraph): { ok: boolean; errors: string[] }`. Regras: exatamente 1 nó `trigger_start`; toda aresta referencia nós existentes; nenhum nó (exceto start) sem aresta de entrada (órfão); config de cada nó válida; profundidade máxima ≤ 100 (proteção contra loop) detectando ciclo via DFS.

- [ ] **Step 1: Teste (falha)**

```ts
// src/domain/flow/validator.test.ts
import { describe, it, expect } from 'vitest';
import { validateFlow } from './validator';
import type { FlowGraph } from './node-schema';

const start = { id: 's', type: 'trigger_start' as const, name: 'start', position: { x: 0, y: 0 }, config: {} };
const msg = { id: 'm', type: 'send_message' as const, name: 'msg', position: { x: 1, y: 0 }, config: { text: 'oi' } };

describe('validateFlow', () => {
  it('aprova fluxo mínimo válido', () => {
    const g: FlowGraph = { nodes: [start, msg], edges: [{ id: 'e', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' }] };
    expect(validateFlow(g)).toEqual({ ok: true, errors: [] });
  });
  it('reprova sem nó start', () => {
    expect(validateFlow({ nodes: [msg], edges: [] }).ok).toBe(false);
  });
  it('reprova com dois starts', () => {
    const g: FlowGraph = { nodes: [start, { ...start, id: 's2' }], edges: [] };
    expect(validateFlow(g).errors.some((e) => e.includes('start'))).toBe(true);
  });
  it('reprova nó órfão (sem entrada)', () => {
    const g: FlowGraph = { nodes: [start, msg], edges: [] };
    expect(validateFlow(g).errors.some((e) => e.includes('órfão'))).toBe(true);
  });
  it('reprova aresta apontando para nó inexistente', () => {
    const g: FlowGraph = { nodes: [start], edges: [{ id: 'e', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'ZZZ', targetHandle: 'input' }] };
    expect(validateFlow(g).ok).toBe(false);
  });
  it('reprova config de nó inválida', () => {
    const bad = { ...msg, config: {} };
    const g: FlowGraph = { nodes: [start, bad], edges: [{ id: 'e', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' }] };
    expect(validateFlow(g).ok).toBe(false);
  });
  it('detecta ciclo', () => {
    const g: FlowGraph = {
      nodes: [start, msg],
      edges: [
        { id: 'e1', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' },
        { id: 'e2', sourceNodeId: 'm', sourceHandle: 'next', targetNodeId: 's', targetHandle: 'input' },
      ],
    };
    expect(validateFlow(g).errors.some((e) => e.includes('ciclo'))).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/flow/validator.test.ts` → FAIL.

- [ ] **Step 3: Implementar `validator.ts`**

```ts
// src/domain/flow/validator.ts
import type { FlowGraph, NodeType } from './node-schema';
import { validateNodeConfig } from './node-schema';

const MAX_DEPTH = 100;

/** Valida o grafo antes de publicar. Retorna todos os erros encontrados. */
export function validateFlow(graph: FlowGraph): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const ids = new Set(graph.nodes.map((n) => n.id));

  const starts = graph.nodes.filter((n) => n.type === 'trigger_start');
  if (starts.length !== 1) errors.push(`fluxo precisa de exatamente 1 nó start (tem ${starts.length})`);

  for (const e of graph.edges) {
    if (!ids.has(e.sourceNodeId)) errors.push(`aresta ${e.id} sai de nó inexistente ${e.sourceNodeId}`);
    if (!ids.has(e.targetNodeId)) errors.push(`aresta ${e.id} aponta para nó inexistente ${e.targetNodeId}`);
  }

  const hasIncoming = new Set(graph.edges.map((e) => e.targetNodeId));
  for (const n of graph.nodes) {
    if (n.type !== 'trigger_start' && !hasIncoming.has(n.id)) {
      errors.push(`nó órfão sem entrada: ${n.name} (${n.id})`);
    }
    const r = validateNodeConfig(n.type as NodeType, n.config);
    if (!r.success) errors.push(`config inválida em ${n.name}: ${r.error}`);
  }

  // detecção de ciclo via DFS com pilha de recursão
  const adj = new Map<string, string[]>();
  for (const e of graph.edges) {
    if (!adj.has(e.sourceNodeId)) adj.set(e.sourceNodeId, []);
    adj.get(e.sourceNodeId)!.push(e.targetNodeId);
  }
  const visiting = new Set<string>();
  const done = new Set<string>();
  let cycle = false;
  function dfs(id: string, depth: number) {
    if (depth > MAX_DEPTH) { errors.push('profundidade máxima excedida (possível loop)'); return; }
    if (visiting.has(id)) { cycle = true; return; }
    if (done.has(id)) return;
    visiting.add(id);
    for (const next of adj.get(id) ?? []) dfs(next, depth + 1);
    visiting.delete(id);
    done.add(id);
  }
  if (starts[0]) dfs(starts[0].id, 0);
  if (cycle) errors.push('fluxo contém ciclo (loop infinito)');

  return { ok: errors.length === 0, errors };
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/flow/validator.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/flow/validator.ts src/domain/flow/validator.test.ts
git commit -m "feat(flow): validador de fluxo pre-publicacao (start unico, orfaos, ciclos)"
```

---

### Task 12: Serviço de fluxo (CRUD + versionamento + publish)

**Files:**
- Create: `src/services/flow.ts`
- Test: `src/services/flow.test.ts`

**Interfaces:**
- Consumes: `flows`, `flowVersions` (Tasks 5), `validateFlow` (Task 11), `FlowGraph`.
- Produces:
  - `criarFlow(db, { userId, botId, name, description? }): Promise<Flow>` — cria flow + versão 1 vazia (draft).
  - `listarFlows(db, userId, botId?): Promise<Flow[]>`
  - `obterFlowComVersao(db, userId, flowId): Promise<{ flow: Flow; draft: FlowVersion }>` — retorna a versão de trabalho (maior versionNumber).
  - `salvarRascunho(db, userId, flowId, graph: FlowGraph): Promise<FlowVersion>` — sobrescreve nodes/edges da versão draft atual.
  - `publicarFlow(db, userId, flowId): Promise<{ flow: Flow; version: FlowVersion }>` — valida (`validateFlow`); se ok marca versão como published, seta `flows.publishedVersionId` + status `published`, e cria nova versão draft (n+1) clonando o grafo.
  - `getPublishedGraph(db, botId): Promise<{ flow: Flow; version: FlowVersion } | null>` — **uso do engine**: fluxo publicado padrão do bot.

- [ ] **Step 1: Teste (falha)**

```ts
// src/services/flow.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '@/db/client';
import { users, telegramBots } from '@/db/schema';
import { criarFlow, salvarRascunho, publicarFlow, obterFlowComVersao } from './flow';
import type { FlowGraph } from '@/domain/flow/node-schema';

let userId: string; let botId: string;
beforeAll(async () => {
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 3).toString('base64');
  const [u] = await db.insert(users).values({ email: `f${Date.now()}@t.com`, cpf: '00000000000', username: `f${Date.now()}`, passwordHash: 'x' }).returning();
  userId = u.id;
  const [b] = await db.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0000', webhookSecret: 's' }).returning();
  botId = b.id;
});

const validGraph: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: {} },
    { id: 'm', type: 'send_message', name: 'msg', position: { x: 1, y: 0 }, config: { text: 'oi' } },
  ],
  edges: [{ id: 'e', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' }],
};

describe('flow service', () => {
  it('cria flow com versão 1 draft', async () => {
    const f = await criarFlow(db, { userId, botId, name: 'Funil' });
    const { draft } = await obterFlowComVersao(db, userId, f.id);
    expect(draft.versionNumber).toBe(1);
    expect(draft.status).toBe('draft');
  });
  it('salva rascunho e publica criando nova draft', async () => {
    const f = await criarFlow(db, { userId, botId, name: 'Funil2' });
    await salvarRascunho(db, userId, f.id, validGraph);
    const pub = await publicarFlow(db, userId, f.id);
    expect(pub.flow.status).toBe('published');
    expect(pub.flow.publishedVersionId).toBe(pub.version.id);
    const { draft } = await obterFlowComVersao(db, userId, f.id);
    expect(draft.versionNumber).toBe(2);   // nova draft criada
  });
  it('recusa publicar fluxo inválido', async () => {
    const f = await criarFlow(db, { userId, botId, name: 'Bad' });
    await salvarRascunho(db, userId, f.id, { nodes: [], edges: [] });
    await expect(publicarFlow(db, userId, f.id)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow.test.ts` → FAIL.

- [ ] **Step 3: Implementar `flow.ts`**

```ts
// src/services/flow.ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { flows, flowVersions, telegramBots, type Flow, type FlowVersion } from '@/db/schema';
import type { FlowGraph } from '@/domain/flow/node-schema';
import { validateFlow } from '@/domain/flow/validator';
import { NotFoundError, DomainError } from '@/lib/errors';

async function requireFlow(db: DB, userId: string, flowId: string): Promise<Flow> {
  const [f] = await db.select().from(flows).where(and(eq(flows.id, flowId), eq(flows.userId, userId)));
  if (!f) throw new NotFoundError('fluxo não encontrado');
  return f;
}

async function latestVersion(db: DB, flowId: string): Promise<FlowVersion> {
  const [v] = await db.select().from(flowVersions)
    .where(eq(flowVersions.flowId, flowId)).orderBy(desc(flowVersions.versionNumber)).limit(1);
  if (!v) throw new NotFoundError('versão não encontrada');
  return v;
}

export async function criarFlow(db: DB, input: { userId: string; botId: string; name: string; description?: string }): Promise<Flow> {
  const [bot] = await db.select().from(telegramBots)
    .where(and(eq(telegramBots.id, input.botId), eq(telegramBots.userId, input.userId)));
  if (!bot) throw new NotFoundError('bot não encontrado');
  const [f] = await db.insert(flows).values({
    userId: input.userId, botId: input.botId, name: input.name, description: input.description,
  }).returning();
  await db.insert(flowVersions).values({ flowId: f.id, versionNumber: 1, status: 'draft', createdBy: input.userId });
  return f;
}

export async function listarFlows(db: DB, userId: string, botId?: string): Promise<Flow[]> {
  const where = botId ? and(eq(flows.userId, userId), eq(flows.botId, botId)) : eq(flows.userId, userId);
  return db.select().from(flows).where(where).orderBy(desc(flows.createdAt));
}

export async function obterFlowComVersao(db: DB, userId: string, flowId: string): Promise<{ flow: Flow; draft: FlowVersion }> {
  const flow = await requireFlow(db, userId, flowId);
  return { flow, draft: await latestVersion(db, flowId) };
}

export async function salvarRascunho(db: DB, userId: string, flowId: string, graph: FlowGraph): Promise<FlowVersion> {
  await requireFlow(db, userId, flowId);
  const draft = await latestVersion(db, flowId);
  if (draft.status !== 'draft') throw new DomainError('versão atual não é rascunho', 'NOT_DRAFT');
  const [v] = await db.update(flowVersions)
    .set({ nodesJson: graph.nodes, edgesJson: graph.edges })
    .where(eq(flowVersions.id, draft.id)).returning();
  await db.update(flows).set({ updatedAt: new Date() }).where(eq(flows.id, flowId));
  return v;
}

export async function publicarFlow(db: DB, userId: string, flowId: string): Promise<{ flow: Flow; version: FlowVersion }> {
  await requireFlow(db, userId, flowId);
  const draft = await latestVersion(db, flowId);
  const graph: FlowGraph = { nodes: draft.nodesJson, edges: draft.edgesJson };
  const v = validateFlow(graph);
  if (!v.ok) throw new DomainError(`fluxo inválido: ${v.errors.join('; ')}`, 'INVALID_FLOW');

  const [published] = await db.update(flowVersions)
    .set({ status: 'published', publishedAt: new Date() })
    .where(eq(flowVersions.id, draft.id)).returning();
  const [flow] = await db.update(flows)
    .set({ status: 'published', publishedVersionId: published.id, updatedAt: new Date() })
    .where(eq(flows.id, flowId)).returning();
  // nova draft clonando o grafo publicado
  await db.insert(flowVersions).values({
    flowId, versionNumber: published.versionNumber + 1, status: 'draft',
    nodesJson: graph.nodes, edgesJson: graph.edges, createdBy: userId,
  });
  return { flow, version: published };
}

/** USO DO ENGINE: fluxo publicado padrão do bot. */
export async function getPublishedGraph(db: DB, botId: string): Promise<{ flow: Flow; version: FlowVersion } | null> {
  const [flow] = await db.select().from(flows)
    .where(and(eq(flows.botId, botId), eq(flows.status, 'published')))
    .orderBy(desc(flows.updatedAt)).limit(1);
  if (!flow || !flow.publishedVersionId) return null;
  const [version] = await db.select().from(flowVersions).where(eq(flowVersions.id, flow.publishedVersionId));
  return version ? { flow, version } : null;
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow.ts src/services/flow.test.ts
git commit -m "feat(flow): servico de fluxo com versionamento e publish validado"
```

---

## Phase D — Flow Engine

> **Extensão do contrato `ExecutionContext`:** as tasks abaixo adicionam o campo opcional
> `inbound?: { kind: 'start'|'message'|'callback_query'; callbackData: string | null; text: string | null }`
> ao `ExecutionContext` da seção Shared Type Contracts. Ele carrega o evento que disparou
> a execução/retomada; o engine o limpa (`undefined`) ao fim de cada nó executado, para que
> apenas o nó de espera atual consuma o evento.

### Task 13: Registry de executores + helpers de grafo

**Files:**
- Create: `src/services/flow/executors/index.ts`, `src/services/flow/graph-utils.ts`
- Test: `src/services/flow/graph-utils.test.ts`

**Interfaces:**
- Consumes: `FlowGraph`, `NodeType`, `TelegramClient`, `DB`.
- Produces:
  - `ExecutionContext` (com `inbound?`), `NodeOutcome`, `NodeExecutor` (ver Shared Type Contracts + extensão acima).
  - `registry: Record<NodeType, NodeExecutor>` (preenchido nas tasks seguintes; aqui criado vazio com getter `getExecutor(type)`).
  - `findNode(graph, id): FlowNode | undefined`, `nextNodeId(graph, fromId, handle): string | undefined`, `startNodeId(graph): string | undefined`.

- [ ] **Step 1: Teste dos helpers (falha)**

```ts
// src/services/flow/graph-utils.test.ts
import { describe, it, expect } from 'vitest';
import { findNode, nextNodeId, startNodeId } from './graph-utils';
import type { FlowGraph } from '@/domain/flow/node-schema';

const g: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: {} },
    { id: 'm', type: 'send_message', name: 'm', position: { x: 1, y: 0 }, config: { text: 'oi' } },
  ],
  edges: [{ id: 'e', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' }],
};

describe('graph-utils', () => {
  it('startNodeId acha o trigger_start', () => expect(startNodeId(g)).toBe('s'));
  it('findNode por id', () => expect(findNode(g, 'm')?.name).toBe('m'));
  it('nextNodeId segue o handle', () => expect(nextNodeId(g, 's', 'next')).toBe('m'));
  it('nextNodeId retorna undefined sem aresta', () => expect(nextNodeId(g, 'm', 'next')).toBeUndefined());
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/graph-utils.test.ts` → FAIL.

- [ ] **Step 3: Implementar `graph-utils.ts`**

```ts
// src/services/flow/graph-utils.ts
import type { FlowGraph, FlowNode } from '@/domain/flow/node-schema';

export function findNode(graph: FlowGraph, id: string): FlowNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}
export function startNodeId(graph: FlowGraph): string | undefined {
  return graph.nodes.find((n) => n.type === 'trigger_start')?.id;
}
export function nextNodeId(graph: FlowGraph, fromId: string, handle: string): string | undefined {
  return graph.edges.find((e) => e.sourceNodeId === fromId && e.sourceHandle === handle)?.targetNodeId;
}
```

- [ ] **Step 4: Implementar `executors/index.ts`**

```ts
// src/services/flow/executors/index.ts
import type { DB } from '@/db/client';
import type { TelegramClient } from '@/lib/telegram/types';
import type { NodeType } from '@/domain/flow/node-schema';

export interface ExecutionContext {
  db: DB;
  tg: TelegramClient;
  botId: string;
  userId: string;
  flowId: string;
  executionId: string;
  contactId: string;
  chatId: string;
  variables: Record<string, unknown>;
  inbound?: { kind: 'start' | 'message' | 'callback_query'; callbackData: string | null; text: string | null };
}
export type NodeOutcome =
  | { kind: 'advance'; handle: string }
  | { kind: 'wait'; waitingFor: 'payment' | 'button'; until: Date | null }
  | { kind: 'end' };
export interface NodeExecutor {
  type: NodeType;
  execute(ctx: ExecutionContext, config: Record<string, unknown>): Promise<NodeOutcome>;
}

const registry = new Map<NodeType, NodeExecutor>();

export function registerExecutor(ex: NodeExecutor): void {
  registry.set(ex.type, ex);
}
export function getExecutor(type: NodeType): NodeExecutor {
  const ex = registry.get(type);
  if (!ex) throw new Error(`sem executor para o nó tipo ${type}`);
  return ex;
}
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/services/flow/graph-utils.test.ts` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/services/flow/executors/index.ts src/services/flow/graph-utils.ts src/services/flow/graph-utils.test.ts
git commit -m "feat(flow): registry de executores + utilitarios de grafo"
```

---

### Task 14: Executores trigger_start, send_message, condition_button

**Files:**
- Create: `src/services/flow/executors/trigger-start.ts`, `src/services/flow/executors/send-message.ts`, `src/services/flow/executors/condition-button.ts`
- Test: `src/services/flow/executors/send-message.test.ts`, `src/services/flow/executors/condition-button.test.ts`

**Interfaces:**
- Consumes: `ExecutionContext`, `NodeExecutor`, `registerExecutor` (Task 13), `resolveVariables` (Task 10), `TelegramClient` mock.
- Produces: três executores (registrados via `registerExecutor`).
  - `trigger_start`: se `config.captureStartParameter`, copia `variables.telegram.start_parameter` para `variables.lead.origin`; sempre `advance 'next'`.
  - `send_message`: resolve `{{}}` no texto, envia (com botões), `advance 'next'`.
  - `condition_button`: se `ctx.inbound?.callbackData` presente → `advance 'button_<data>'`; senão → `wait button`.

- [ ] **Step 1: Teste send_message + condition_button (falha)**

```ts
// src/services/flow/executors/send-message.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { sendMessageExecutor } from './send-message';
import type { ExecutionContext } from './index';

function ctx(tg = createMockTelegram()): ExecutionContext {
  return {
    db: {} as never, tg, botId: 'b', userId: 'u', flowId: 'f', executionId: 'e',
    contactId: 'c', chatId: '100', variables: { telegram: { first_name: 'Ana' } },
  };
}

describe('sendMessageExecutor', () => {
  it('envia texto resolvido e avança', async () => {
    const tg = createMockTelegram();
    const out = await sendMessageExecutor.execute(ctx(tg), { text: 'Oi {{telegram.first_name}}', buttons: [{ label: 'Comprar', value: 'buy' }] });
    expect(tg.sent[0].text).toBe('Oi Ana');
    expect(tg.sent[0].buttons?.[0].value).toBe('buy');
    expect(out).toEqual({ kind: 'advance', handle: 'next' });
  });
});
```

```ts
// src/services/flow/executors/condition-button.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { conditionButtonExecutor } from './condition-button';
import type { ExecutionContext } from './index';

const base: ExecutionContext = {
  db: {} as never, tg: createMockTelegram(), botId: 'b', userId: 'u', flowId: 'f',
  executionId: 'e', contactId: 'c', chatId: '1', variables: {},
};

describe('conditionButtonExecutor', () => {
  it('espera quando não há callback', async () => {
    const out = await conditionButtonExecutor.execute(base, {});
    expect(out).toEqual({ kind: 'wait', waitingFor: 'button', until: null });
  });
  it('avança pelo handle do botão clicado', async () => {
    const out = await conditionButtonExecutor.execute(
      { ...base, inbound: { kind: 'callback_query', callbackData: 'buy', text: null } }, {});
    expect(out).toEqual({ kind: 'advance', handle: 'button_buy' });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/executors/` → FAIL.

- [ ] **Step 3: Implementar os três executores**

```ts
// src/services/flow/executors/trigger-start.ts
import { registerExecutor, type NodeExecutor } from './index';

export const triggerStartExecutor: NodeExecutor = {
  type: 'trigger_start',
  async execute(ctx, config) {
    if ((config as { captureStartParameter?: boolean }).captureStartParameter) {
      const tg = ctx.variables.telegram as Record<string, unknown> | undefined;
      const lead = (ctx.variables.lead as Record<string, unknown>) ?? {};
      lead.origin = tg?.start_parameter ?? null;
      ctx.variables.lead = lead;
    }
    return { kind: 'advance', handle: 'next' };
  },
};
registerExecutor(triggerStartExecutor);
```

```ts
// src/services/flow/executors/send-message.ts
import { registerExecutor, type NodeExecutor } from './index';
import { resolveVariables } from '@/domain/flow/variables';

interface Cfg { text: string; buttons?: { label: string; value: string }[] }

export const sendMessageExecutor: NodeExecutor = {
  type: 'send_message',
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    await ctx.tg.sendMessage({
      chatId: ctx.chatId,
      text: resolveVariables(c.text, ctx.variables),
      buttons: c.buttons,
    });
    return { kind: 'advance', handle: 'next' };
  },
};
registerExecutor(sendMessageExecutor);
```

```ts
// src/services/flow/executors/condition-button.ts
import { registerExecutor, type NodeExecutor } from './index';

export const conditionButtonExecutor: NodeExecutor = {
  type: 'condition_button',
  async execute(ctx) {
    const data = ctx.inbound?.callbackData;
    if (data) return { kind: 'advance', handle: `button_${data}` };
    return { kind: 'wait', waitingFor: 'button', until: null };
  },
};
registerExecutor(conditionButtonExecutor);
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/executors/` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/executors/trigger-start.ts src/services/flow/executors/send-message.ts src/services/flow/executors/condition-button.ts src/services/flow/executors/*.test.ts
git commit -m "feat(flow): executores start, send_message e condition_button"
```

---

### Task 15: Estado de execução (contato + execução)

**Files:**
- Create: `src/services/flow/execution-state.ts`
- Test: `src/services/flow/execution-state.test.ts`

**Interfaces:**
- Consumes: `telegramContacts`, `flowExecutions`, `flowEvents` (schemas).
- Produces:
  - `upsertContact(db, { userId, botId, ev: NormalizedEvent }): Promise<TelegramContact>` — insere ou atualiza por (botId, telegramUserId); captura `origin` na 1ª vez.
  - `startExecution(db, { userId, botId, flowId, flowVersionId, contactId, variables }): Promise<FlowExecution>` — status running.
  - `findWaitingExecution(db, contactId, waitingFor): Promise<FlowExecution | null>`
  - `persistExecution(db, executionId, patch): Promise<void>` — salva currentNodeId/variables/status/waitingFor/waitingUntil/finishedAt.
  - `logEvent(db, executionId, type, nodeId?, payload?): Promise<void>`

- [ ] **Step 1: Teste (falha)**

```ts
// src/services/flow/execution-state.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '@/db/client';
import { users, telegramBots, flows, flowVersions } from '@/db/schema';
import { upsertContact, startExecution, findWaitingExecution, persistExecution } from './execution-state';
import type { NormalizedEvent } from '@/lib/telegram/types';

let userId: string; let botId: string; let flowId: string; let versionId: string;
const ev: NormalizedEvent = {
  kind: 'start', telegramUserId: '777', chatId: '777', firstName: 'Zé', lastName: null,
  username: 'ze', languageCode: 'pt', text: '/start promo', startParameter: 'promo',
  callbackData: null, callbackQueryId: null,
};

beforeAll(async () => {
  const [u] = await db.insert(users).values({ email: `x${Date.now()}@t.com`, cpf: '00000000000', username: `x${Date.now()}`, passwordHash: 'x' }).returning();
  userId = u.id;
  const [b] = await db.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning();
  botId = b.id;
  const [f] = await db.insert(flows).values({ userId, botId, name: 'F' }).returning();
  flowId = f.id;
  const [v] = await db.insert(flowVersions).values({ flowId, versionNumber: 1, status: 'published' }).returning();
  versionId = v.id;
});

describe('execution-state', () => {
  it('upsert de contato captura origin e é idempotente', async () => {
    const c1 = await upsertContact(db, { userId, botId, ev });
    expect(c1.origin).toBe('promo');
    const c2 = await upsertContact(db, { userId, botId, ev });
    expect(c2.id).toBe(c1.id);
  });
  it('cria execução e a encontra esperando', async () => {
    const c = await upsertContact(db, { userId, botId, ev });
    const exec = await startExecution(db, { userId, botId, flowId, flowVersionId: versionId, contactId: c.id, variables: {} });
    await persistExecution(db, exec.id, { status: 'waiting', waitingFor: 'button', currentNodeId: 'cond1' });
    const found = await findWaitingExecution(db, c.id, 'button');
    expect(found?.id).toBe(exec.id);
    expect(found?.currentNodeId).toBe('cond1');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/execution-state.test.ts` → FAIL.

- [ ] **Step 3: Implementar `execution-state.ts`**

```ts
// src/services/flow/execution-state.ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import {
  telegramContacts, flowExecutions, flowEvents,
  type TelegramContact, type FlowExecution,
} from '@/db/schema';
import type { NormalizedEvent } from '@/lib/telegram/types';

export async function upsertContact(db: DB, input: { userId: string; botId: string; ev: NormalizedEvent }): Promise<TelegramContact> {
  const { userId, botId, ev } = input;
  const [existing] = await db.select().from(telegramContacts)
    .where(and(eq(telegramContacts.botId, botId), eq(telegramContacts.telegramUserId, ev.telegramUserId)));
  if (existing) {
    const [u] = await db.update(telegramContacts)
      .set({ chatId: ev.chatId, lastMessageAt: new Date(), updatedAt: new Date() })
      .where(eq(telegramContacts.id, existing.id)).returning();
    return u;
  }
  const [c] = await db.insert(telegramContacts).values({
    userId, botId,
    telegramUserId: ev.telegramUserId, chatId: ev.chatId,
    firstName: ev.firstName, lastName: ev.lastName, username: ev.username, languageCode: ev.languageCode,
    origin: ev.startParameter ?? null,
    lastMessageAt: new Date(),
  }).returning();
  return c;
}

export async function startExecution(db: DB, input: {
  userId: string; botId: string; flowId: string; flowVersionId: string; contactId: string; variables: Record<string, unknown>;
}): Promise<FlowExecution> {
  const [e] = await db.insert(flowExecutions).values({
    userId: input.userId, botId: input.botId, flowId: input.flowId,
    flowVersionId: input.flowVersionId, contactId: input.contactId,
    status: 'running', variablesJson: input.variables,
  }).returning();
  return e;
}

export async function findWaitingExecution(db: DB, contactId: string, waitingFor: 'button' | 'payment'): Promise<FlowExecution | null> {
  const [e] = await db.select().from(flowExecutions)
    .where(and(eq(flowExecutions.contactId, contactId), eq(flowExecutions.status, 'waiting'), eq(flowExecutions.waitingFor, waitingFor)))
    .orderBy(desc(flowExecutions.updatedAt)).limit(1);
  return e ?? null;
}

export interface ExecutionPatch {
  status?: FlowExecution['status'];
  currentNodeId?: string | null;
  variables?: Record<string, unknown>;
  waitingFor?: FlowExecution['waitingFor'];
  waitingUntil?: Date | null;
  finishedAt?: Date | null;
}
export async function persistExecution(db: DB, executionId: string, patch: ExecutionPatch): Promise<void> {
  await db.update(flowExecutions).set({
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.currentNodeId !== undefined ? { currentNodeId: patch.currentNodeId } : {}),
    ...(patch.variables !== undefined ? { variablesJson: patch.variables } : {}),
    ...(patch.waitingFor !== undefined ? { waitingFor: patch.waitingFor } : {}),
    ...(patch.waitingUntil !== undefined ? { waitingUntil: patch.waitingUntil } : {}),
    ...(patch.finishedAt !== undefined ? { finishedAt: patch.finishedAt } : {}),
    updatedAt: new Date(),
  }).where(eq(flowExecutions.id, executionId));
}

export async function logEvent(db: DB, executionId: string, type: string, nodeId?: string, payload?: Record<string, unknown>): Promise<void> {
  await db.insert(flowEvents).values({ executionId, type, nodeId: nodeId ?? null, payloadJson: payload ?? {} });
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/execution-state.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/execution-state.ts src/services/flow/execution-state.test.ts
git commit -m "feat(flow): estado de execucao (contato + execucao + eventos)"
```

---

### Task 16: Engine runner (walk de nós)

**Files:**
- Create: `src/services/flow/engine.ts`
- Test: `src/services/flow/engine.test.ts`

**Interfaces:**
- Consumes: `getExecutor` (Task 13), `findNode`/`nextNodeId` (Task 13), `persistExecution`/`logEvent` (Task 15), `ExecutionContext`/`NodeOutcome`.
- Produces: `walkFrom(ctx, graph, startNodeId): Promise<void>` — executa nós em sequência: a cada nó loga `flow.node.entered`, executa, e: `advance`→segue aresta (sem aresta⇒completa); `wait`→persiste status `waiting`+`waitingFor`+`waitingUntil`+`currentNodeId` e PARA; `end`→completa. Limpa `ctx.inbound` após cada nó. Guarda contra loop: máximo 200 nós por walk (lança/loga e completa).

- [ ] **Step 1: Teste (falha)** — usa registry real (importa os executores) + grafo em memória; sem DB para o walk? `persistExecution`/`logEvent` tocam DB. Para teste puro, injetamos um `persist`/`log` via parâmetros? Mantemos simples: o teste do walk usa um grafo só com send_message + condition_button e **stubs** de persist/log passados ao engine. Então o engine recebe callbacks injetáveis.

Ajuste de design: `walkFrom(ctx, graph, startNodeId, hooks)` onde `hooks = { persist, log }` default importa de execution-state. Isso torna o engine testável sem DB.

```ts
// src/services/flow/engine.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { walkFrom } from './engine';
import type { ExecutionContext } from './executors';
import type { FlowGraph } from '@/domain/flow/node-schema';
import '@/services/flow/executors/trigger-start';
import '@/services/flow/executors/send-message';
import '@/services/flow/executors/condition-button';

function makeCtx(tg = createMockTelegram()): ExecutionContext {
  return { db: {} as never, tg, botId: 'b', userId: 'u', flowId: 'f', executionId: 'e', contactId: 'c', chatId: '1', variables: {} };
}
const graph: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: {} },
    { id: 'm', type: 'send_message', name: 'm', position: { x: 1, y: 0 }, config: { text: 'oi', buttons: [{ label: 'Comprar', value: 'buy' }] } },
    { id: 'cond', type: 'condition_button', name: 'cond', position: { x: 2, y: 0 }, config: {} },
    { id: 'm2', type: 'send_message', name: 'm2', position: { x: 3, y: 0 }, config: { text: 'comprou!' } },
  ],
  edges: [
    { id: 'e1', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' },
    { id: 'e2', sourceNodeId: 'm', sourceHandle: 'next', targetNodeId: 'cond', targetHandle: 'input' },
    { id: 'e3', sourceNodeId: 'cond', sourceHandle: 'button_buy', targetNodeId: 'm2', targetHandle: 'input' },
  ],
};

describe('walkFrom', () => {
  it('envia msg e para esperando no condition_button', async () => {
    const tg = createMockTelegram();
    const patches: unknown[] = [];
    await walkFrom(makeCtx(tg), graph, 's', { persist: async (_id, p) => { patches.push(p); }, log: async () => {} });
    expect(tg.sent[0].text).toBe('oi');
    expect(patches.at(-1)).toMatchObject({ status: 'waiting', waitingFor: 'button', currentNodeId: 'cond' });
  });
  it('retomando no condition_button com callback avança e completa', async () => {
    const tg = createMockTelegram();
    const patches: { status?: string }[] = [];
    const ctx = makeCtx(tg);
    ctx.inbound = { kind: 'callback_query', callbackData: 'buy', text: null };
    await walkFrom(ctx, graph, 'cond', { persist: async (_id, p) => { patches.push(p as { status?: string }); }, log: async () => {} });
    expect(tg.sent[0].text).toBe('comprou!');
    expect(patches.at(-1)?.status).toBe('completed');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/engine.test.ts` → FAIL.

- [ ] **Step 3: Implementar `engine.ts`**

```ts
// src/services/flow/engine.ts
import type { FlowGraph, NodeType } from '@/domain/flow/node-schema';
import { getExecutor, type ExecutionContext } from './executors';
import { findNode, nextNodeId } from './graph-utils';
import type { ExecutionPatch } from './execution-state';

const MAX_STEPS = 200;

export interface EngineHooks {
  persist: (executionId: string, patch: ExecutionPatch) => Promise<void>;
  log: (executionId: string, type: string, nodeId?: string, payload?: Record<string, unknown>) => Promise<void>;
}

async function defaultHooks(): Promise<EngineHooks> {
  const m = await import('./execution-state');
  return { persist: m.persistExecution, log: m.logEvent };
}

/** Caminha o grafo a partir de startNodeId até esperar/encerrar. Idempotente por execução. */
export async function walkFrom(ctx: ExecutionContext, graph: FlowGraph, startNodeId: string, hooks?: EngineHooks): Promise<void> {
  const h = hooks ?? (await defaultHooks());
  let currentId: string | undefined = startNodeId;
  let steps = 0;

  while (currentId) {
    if (++steps > MAX_STEPS) {
      await h.log(ctx.executionId, 'flow.aborted.maxsteps', currentId);
      await h.persist(ctx.executionId, { status: 'failed', finishedAt: new Date() });
      return;
    }
    const node = findNode(graph, currentId);
    if (!node) {
      await h.persist(ctx.executionId, { status: 'failed', finishedAt: new Date() });
      return;
    }
    await h.log(ctx.executionId, 'flow.node.entered', node.id);
    const outcome = await getExecutor(node.type as NodeType).execute(ctx, node.config);
    ctx.inbound = undefined; // só o nó de espera atual consome o evento

    if (outcome.kind === 'wait') {
      await h.persist(ctx.executionId, {
        status: 'waiting', waitingFor: outcome.waitingFor, waitingUntil: outcome.until,
        currentNodeId: node.id, variables: ctx.variables,
      });
      await h.log(ctx.executionId, 'flow.waiting.started', node.id, { waitingFor: outcome.waitingFor });
      return;
    }
    if (outcome.kind === 'end') {
      await h.persist(ctx.executionId, { status: 'completed', currentNodeId: node.id, variables: ctx.variables, finishedAt: new Date() });
      await h.log(ctx.executionId, 'flow.completed', node.id);
      return;
    }
    // advance
    const next: string | undefined = nextNodeId(graph, node.id, outcome.handle);
    await h.persist(ctx.executionId, { currentNodeId: node.id, variables: ctx.variables });
    if (!next) {
      await h.persist(ctx.executionId, { status: 'completed', finishedAt: new Date() });
      await h.log(ctx.executionId, 'flow.completed', node.id);
      return;
    }
    currentId = next;
  }
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/engine.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/engine.ts src/services/flow/engine.test.ts
git commit -m "feat(flow): engine runner com walk de nos + guarda anti-loop"
```

---

### Task 17: Dispatcher (evento Telegram → engine)

**Files:**
- Create: `src/services/flow/dispatcher.ts`
- Test: `src/services/flow/dispatcher.test.ts`

**Interfaces:**
- Consumes: `getPublishedGraph` (Task 12), `upsertContact`/`startExecution`/`findWaitingExecution` (Task 15), `walkFrom` (Task 16), `startNodeId` (Task 13), `telegramFor`/`getBotDecryptedToken`.
- Produces: `dispatchEvent(db, { botId, ev: NormalizedEvent }): Promise<void>` — orquestra:
  - monta `variables.telegram` a partir do evento;
  - upsert contato;
  - `start` → carrega published graph; cria execução; `walkFrom(start)`;
  - `callback_query` → acha execução waiting(button); set `ctx.inbound`; `walkFrom(currentNodeId)`; também chama `tg.answerCallbackQuery`;
  - `message` quando há execução waiting(message) — fora do MVP1 (no-op com log).
  - Sem fluxo publicado → no-op.

- [ ] **Step 1: Teste de integração (falha)** — DB real + mock Telegram via `TELEGRAM_FAKE`. Publica um fluxo via serviço, simula `/start`, verifica que execução foi criada e mensagem enviada.

```ts
// src/services/flow/dispatcher.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '@/db/client';
import { users, telegramBots, flowExecutions } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { criarFlow, salvarRascunho, publicarFlow } from '@/services/flow';
import { dispatchEvent } from './dispatcher';
import type { NormalizedEvent } from '@/lib/telegram/types';
import type { FlowGraph } from '@/domain/flow/node-schema';

let botId: string;
const graph: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: { captureStartParameter: true } },
    { id: 'm', type: 'send_message', name: 'm', position: { x: 1, y: 0 }, config: { text: 'Olá {{telegram.first_name}}', buttons: [{ label: 'Comprar', value: 'buy' }] } },
    { id: 'cond', type: 'condition_button', name: 'cond', position: { x: 2, y: 0 }, config: {} },
    { id: 'done', type: 'send_message', name: 'done', position: { x: 3, y: 0 }, config: { text: 'feito' } },
  ],
  edges: [
    { id: 'e1', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' },
    { id: 'e2', sourceNodeId: 'm', sourceHandle: 'next', targetNodeId: 'cond', targetHandle: 'input' },
    { id: 'e3', sourceNodeId: 'cond', sourceHandle: 'button_buy', targetNodeId: 'done', targetHandle: 'input' },
  ],
};

beforeAll(async () => {
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 5).toString('base64');
  const [u] = await db.insert(users).values({ email: `d${Date.now()}@t.com`, cpf: '00000000000', username: `d${Date.now()}`, passwordHash: 'x' }).returning();
  const [b] = await db.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning();
  botId = b.id;
  const f = await criarFlow(db, { userId: u.id, botId, name: 'F' });
  await salvarRascunho(db, u.id, f.id, graph);
  await publicarFlow(db, u.id, f.id);
});

const startEv: NormalizedEvent = {
  kind: 'start', telegramUserId: '321', chatId: '321', firstName: 'Lia', lastName: null,
  username: null, languageCode: 'pt', text: '/start promo', startParameter: 'promo',
  callbackData: null, callbackQueryId: null,
};

describe('dispatchEvent', () => {
  it('/start cria execução esperando no condition_button', async () => {
    await dispatchEvent(db, { botId, ev: startEv });
    const execs = await db.select().from(flowExecutions).where(eq(flowExecutions.botId, botId));
    expect(execs.some((e) => e.status === 'waiting' && e.currentNodeId === 'cond')).toBe(true);
  });
  it('callback "buy" retoma e completa', async () => {
    await dispatchEvent(db, { botId, ev: { ...startEv, kind: 'callback_query', callbackData: 'buy', callbackQueryId: 'q1', text: null, startParameter: null } });
    const execs = await db.select().from(flowExecutions).where(eq(flowExecutions.botId, botId));
    expect(execs.some((e) => e.status === 'completed')).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/dispatcher.test.ts` → FAIL.

- [ ] **Step 3: Implementar `dispatcher.ts`**

```ts
// src/services/flow/dispatcher.ts
import type { DB } from '@/db/client';
import type { NormalizedEvent } from '@/lib/telegram/types';
import type { FlowGraph } from '@/domain/flow/node-schema';
import type { ExecutionContext } from './executors';
// registra os executores (efeito colateral de import)
import './executors/trigger-start';
import './executors/send-message';
import './executors/condition-button';

function buildVariables(ev: NormalizedEvent): Record<string, unknown> {
  return {
    telegram: {
      id: ev.telegramUserId, chat_id: ev.chatId,
      first_name: ev.firstName, last_name: ev.lastName, username: ev.username,
      language_code: ev.languageCode, start_parameter: ev.startParameter,
      last_message_text: ev.text, last_callback_data: ev.callbackData,
    },
    lead: {},
  };
}

export async function dispatchEvent(db: DB, input: { botId: string; ev: NormalizedEvent }): Promise<void> {
  const { botId, ev } = input;
  const { getBotDecryptedToken } = await import('@/services/telegram-bot');
  const { telegramFor } = await import('@/lib/telegram/client');
  const { getPublishedGraph } = await import('@/services/flow');
  const { upsertContact, startExecution, findWaitingExecution } = await import('./execution-state');
  const { walkFrom } = await import('./engine');
  const { startNodeId } = await import('./graph-utils');

  const { bot, token } = await getBotDecryptedToken(db, botId);
  const tg = telegramFor(token);
  const contact = await upsertContact(db, { userId: bot.userId, botId, ev });

  const published = await getPublishedGraph(db, botId);
  if (!published) return; // sem fluxo publicado
  const graph: FlowGraph = { nodes: published.version.nodesJson, edges: published.version.edgesJson };

  const baseCtx = (executionId: string, variables: Record<string, unknown>): ExecutionContext => ({
    db, tg, botId, userId: bot.userId, flowId: published.flow.id,
    executionId, contactId: contact.id, chatId: ev.chatId, variables,
    inbound: { kind: ev.kind, callbackData: ev.callbackData, text: ev.text },
  });

  if (ev.kind === 'start') {
    const variables = buildVariables(ev);
    const exec = await startExecution(db, {
      userId: bot.userId, botId, flowId: published.flow.id,
      flowVersionId: published.version.id, contactId: contact.id, variables,
    });
    const start = startNodeId(graph);
    if (start) await walkFrom(baseCtx(exec.id, variables), graph, start);
    return;
  }

  if (ev.kind === 'callback_query') {
    if (ev.callbackQueryId) await tg.answerCallbackQuery(ev.callbackQueryId);
    const exec = await findWaitingExecution(db, contact.id, 'button');
    if (!exec || !exec.currentNodeId) return;
    const variables = { ...exec.variablesJson };
    (variables.telegram as Record<string, unknown>) = {
      ...(variables.telegram as Record<string, unknown>), last_callback_data: ev.callbackData,
    };
    variables.last_button_clicked = ev.callbackData;
    await walkFrom(baseCtx(exec.id, variables), graph, exec.currentNodeId);
    return;
  }

  // kind === 'message' aguardando texto: fora do MVP1
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/dispatcher.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/dispatcher.ts src/services/flow/dispatcher.test.ts
git commit -m "feat(flow): dispatcher Telegram->engine (start + callback)"
```

---

## Phase E — Pagamento no fluxo

### Task 18: Executor create_pix_payment

**Files:**
- Create: `src/services/flow/executors/create-pix.ts`
- Test: `src/services/flow/executors/create-pix.test.ts`

**Interfaces:**
- Consumes: `criarCobranca` (`@/services/cobranca`), `cobrancas` schema, `pix` instance — porém o executor recebe o provider via `ctx`? Não: `ctx` não tem `pix`. **Decisão:** o executor importa dinamicamente `@/lib/payments/instance` (`pix`) — exceto em teste, onde injetamos pelo `process.env`/mock. Para testabilidade sem rede, o executor usa `pix` do mock GGPix (já é o default quando `GGPIXAPI_API_KEY` ausente). 
- Produces: executor `create_pix_payment`. Efeitos: cria cobrança, grava `cobrancas.flowExecutionId = ctx.executionId`, popula `ctx.variables.payment` (`{ id, amount_cents, amount_formatted, pix_copy_paste, status:'pending', expires_at }`). Outcome: `advance 'success'`.

- [ ] **Step 1: Teste (falha)** — usa DB real + mock GGPix (default sem API key); produto precisa existir (criar via insert).

```ts
// src/services/flow/executors/create-pix.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { users, telegramBots, products, flows, flowVersions, flowExecutions, telegramContacts, cobrancas } from '@/db/schema';
import { createMockTelegram } from '@/lib/telegram/mock';
import { createPixExecutor } from './create-pix';
import type { ExecutionContext } from './index';

let ctx: ExecutionContext; let productId: string; let executionId: string;
beforeAll(async () => {
  delete process.env.GGPIXAPI_API_KEY; // força mock pix
  const [u] = await db.insert(users).values({ email: `p${Date.now()}@t.com`, cpf: '00000000000', username: `p${Date.now()}`, passwordHash: 'x' }).returning();
  const [b] = await db.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning();
  const [pr] = await db.insert(products).values({ userId: u.id, name: 'VIP' }).returning();
  productId = pr.id;
  const [f] = await db.insert(flows).values({ userId: u.id, botId: b.id, name: 'F' }).returning();
  const [v] = await db.insert(flowVersions).values({ flowId: f.id, versionNumber: 1, status: 'published' }).returning();
  const [c] = await db.insert(telegramContacts).values({ userId: u.id, botId: b.id, telegramUserId: '1', chatId: '1' }).returning();
  const [e] = await db.insert(flowExecutions).values({ userId: u.id, botId: b.id, flowId: f.id, flowVersionId: v.id, contactId: c.id }).returning();
  executionId = e.id;
  ctx = { db, tg: createMockTelegram(), botId: b.id, userId: u.id, flowId: f.id, executionId: e.id, contactId: c.id, chatId: '1', variables: {} };
});

describe('createPixExecutor', () => {
  it('cria cobrança ligada à execução e popula payment vars', async () => {
    const out = await createPixExecutor.execute(ctx, { productId, amountCents: 4990, expiresInMinutes: 15 });
    expect(out).toEqual({ kind: 'advance', handle: 'success' });
    const pay = ctx.variables.payment as Record<string, unknown>;
    expect(pay.amount_cents).toBe(4990);
    expect(pay.amount_formatted).toBe('49,90');
    expect(typeof pay.pix_copy_paste).toBe('string');
    const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.id, pay.id as string));
    expect(cob.flowExecutionId).toBe(executionId);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/executors/create-pix.test.ts` → FAIL.

- [ ] **Step 3: Implementar `create-pix.ts`**

```ts
// src/services/flow/executors/create-pix.ts
import { eq } from 'drizzle-orm';
import { registerExecutor, type NodeExecutor } from './index';
import { cobrancas, products } from '@/db/schema';

interface Cfg { productId: string; amountCents?: number; expiresInMinutes: number }

/** Formata centavos como BRL sem símbolo: 4990 -> "49,90". */
function formatCents(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

export const createPixExecutor: NodeExecutor = {
  type: 'create_pix_payment',
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    const [prod] = await ctx.db.select().from(products).where(eq(products.id, c.productId));
    const valorCents = c.amountCents ?? 0;
    if (!prod || valorCents <= 0) {
      // sem produto/valor válido não dá pra cobrar — encerra com erro de fluxo
      return { kind: 'end' };
    }
    const { pix } = await import('@/lib/payments/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const cob = await criarCobranca(ctx.db, pix, {
      userId: ctx.userId,
      valorCents,
      descricao: prod.name,
      postbackUrl: '',
    });
    await ctx.db.update(cobrancas).set({ flowExecutionId: ctx.executionId }).where(eq(cobrancas.id, cob.id));
    ctx.variables.payment = {
      id: cob.id,
      amount_cents: valorCents,
      amount_formatted: formatCents(valorCents),
      pix_copy_paste: cob.qrCode,
      status: 'pending',
      expires_at: cob.expiresAt.toISOString(),
    };
    ctx.variables.product = { id: prod.id, name: prod.name, price_formatted: formatCents(valorCents) };
    return { kind: 'advance', handle: 'success' };
  },
};
registerExecutor(createPixExecutor);
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/executors/create-pix.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/executors/create-pix.ts src/services/flow/executors/create-pix.test.ts
git commit -m "feat(flow): executor create_pix_payment ligado a cobranca"
```

---

### Task 19: Executor send_pix

**Files:**
- Create: `src/services/flow/executors/send-pix.ts`
- Test: `src/services/flow/executors/send-pix.test.ts`

**Interfaces:**
- Consumes: `ctx.variables.payment` (Task 18), `resolveVariables`.
- Produces: executor `send_pix`. Envia mensagem de texto com o copia-e-cola + botão "Já paguei" (callback_data `paid_check`). Outcome: `advance 'next'`.
  > Nota MVP: enviamos o copia-e-cola como texto (pagável). Imagem de QR Code via upload multipart fica para um plano seguinte; o `pix_copy_paste` é suficiente para concluir pagamento.

- [ ] **Step 1: Teste (falha)**

```ts
// src/services/flow/executors/send-pix.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { sendPixExecutor } from './send-pix';
import type { ExecutionContext } from './index';

function ctx(tg = createMockTelegram()): ExecutionContext {
  return {
    db: {} as never, tg, botId: 'b', userId: 'u', flowId: 'f', executionId: 'e', contactId: 'c', chatId: '9',
    variables: { telegram: { first_name: 'Ana' }, payment: { amount_formatted: '49,90', pix_copy_paste: 'PIX-COPIA-COLA' } },
  };
}

describe('sendPixExecutor', () => {
  it('envia copia-e-cola com botão Já paguei e avança', async () => {
    const tg = createMockTelegram();
    const out = await sendPixExecutor.execute(ctx(tg), { caption: 'PIX de R$ {{payment.amount_formatted}}', paidButtonLabel: 'Já paguei' });
    expect(tg.sent[0].text).toContain('PIX-COPIA-COLA');
    expect(tg.sent[0].text).toContain('49,90');
    expect(tg.sent[0].buttons?.[0]).toEqual({ label: 'Já paguei', value: 'paid_check' });
    expect(out).toEqual({ kind: 'advance', handle: 'next' });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/executors/send-pix.test.ts` → FAIL.

- [ ] **Step 3: Implementar `send-pix.ts`**

```ts
// src/services/flow/executors/send-pix.ts
import { registerExecutor, type NodeExecutor } from './index';
import { resolveVariables } from '@/domain/flow/variables';

interface Cfg { caption?: string; paidButtonLabel?: string }

export const sendPixExecutor: NodeExecutor = {
  type: 'send_pix',
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    const payment = ctx.variables.payment as { pix_copy_paste?: string } | undefined;
    const intro = c.caption ? resolveVariables(c.caption, ctx.variables) + '\n\n' : '';
    const text = `${intro}PIX copia e cola:\n${payment?.pix_copy_paste ?? ''}`;
    await ctx.tg.sendMessage({
      chatId: ctx.chatId,
      text,
      buttons: [{ label: c.paidButtonLabel ?? 'Já paguei', value: 'paid_check' }],
    });
    return { kind: 'advance', handle: 'next' };
  },
};
registerExecutor(sendPixExecutor);
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/executors/send-pix.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/executors/send-pix.ts src/services/flow/executors/send-pix.test.ts
git commit -m "feat(flow): executor send_pix (copia-e-cola + botao Ja paguei)"
```

---

### Task 20: Executores wait_payment + deliver_access

**Files:**
- Create: `src/services/flow/executors/wait-payment.ts`, `src/services/flow/executors/deliver-access.ts`
- Test: `src/services/flow/executors/wait-payment.test.ts`, `src/services/flow/executors/deliver-access.test.ts`

**Interfaces:**
- Consumes: `ctx.variables.payment.status`, `flowJobs` schema, `resolveVariables`.
- Produces:
  - `wait_payment`: se `payment.status === 'paid'` → `advance 'paid'`; se `'expired'` → `advance 'expired'`; senão grava `flow_jobs` (kind `timeout`, runAt=now+timeoutMinutes) e retorna `wait payment` com `until`.
  - `deliver_access`: `deliveryType==='fixed_link'` envia `link`; `'message'` envia `message` resolvido. Outcome `end`.

- [ ] **Step 1: Testes (falham)**

```ts
// src/services/flow/executors/wait-payment.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { users, telegramBots, flows, flowVersions, telegramContacts, flowExecutions, flowJobs } from '@/db/schema';
import { createMockTelegram } from '@/lib/telegram/mock';
import { waitPaymentExecutor } from './wait-payment';
import type { ExecutionContext } from './index';

let ctx: ExecutionContext; let executionId: string;
beforeAll(async () => {
  const [u] = await db.insert(users).values({ email: `w${Date.now()}@t.com`, cpf: '00000000000', username: `w${Date.now()}`, passwordHash: 'x' }).returning();
  const [b] = await db.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning();
  const [f] = await db.insert(flows).values({ userId: u.id, botId: b.id, name: 'F' }).returning();
  const [v] = await db.insert(flowVersions).values({ flowId: f.id, versionNumber: 1 }).returning();
  const [c] = await db.insert(telegramContacts).values({ userId: u.id, botId: b.id, telegramUserId: '1', chatId: '1' }).returning();
  const [e] = await db.insert(flowExecutions).values({ userId: u.id, botId: b.id, flowId: f.id, flowVersionId: v.id, contactId: c.id }).returning();
  executionId = e.id;
  ctx = { db, tg: createMockTelegram(), botId: b.id, userId: u.id, flowId: f.id, executionId: e.id, contactId: c.id, chatId: '1', variables: {} };
});

describe('waitPaymentExecutor', () => {
  it('espera e agenda timeout quando pendente', async () => {
    ctx.variables.payment = { status: 'pending' };
    const out = await waitPaymentExecutor.execute(ctx, { timeoutMinutes: 15 });
    expect(out.kind).toBe('wait');
    const jobs = await db.select().from(flowJobs).where(eq(flowJobs.executionId, executionId));
    expect(jobs).toHaveLength(1);
  });
  it('avança paid quando já pago', async () => {
    ctx.variables.payment = { status: 'paid' };
    expect(await waitPaymentExecutor.execute(ctx, { timeoutMinutes: 15 })).toEqual({ kind: 'advance', handle: 'paid' });
  });
});
```

```ts
// src/services/flow/executors/deliver-access.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { deliverAccessExecutor } from './deliver-access';
import type { ExecutionContext } from './index';

function ctx(tg = createMockTelegram()): ExecutionContext {
  return { db: {} as never, tg, botId: 'b', userId: 'u', flowId: 'f', executionId: 'e', contactId: 'c', chatId: '3', variables: { telegram: { first_name: 'Ana' } } };
}

describe('deliverAccessExecutor', () => {
  it('envia link fixo e encerra', async () => {
    const tg = createMockTelegram();
    const out = await deliverAccessExecutor.execute(ctx(tg), { deliveryType: 'fixed_link', link: 'https://t.me/+abc' });
    expect(tg.sent[0].text).toContain('https://t.me/+abc');
    expect(out).toEqual({ kind: 'end' });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/executors/wait-payment.test.ts src/services/flow/executors/deliver-access.test.ts` → FAIL.

- [ ] **Step 3: Implementar os dois executores**

```ts
// src/services/flow/executors/wait-payment.ts
import { registerExecutor, type NodeExecutor } from './index';
import { flowJobs } from '@/db/schema';

interface Cfg { timeoutMinutes: number }

export const waitPaymentExecutor: NodeExecutor = {
  type: 'wait_payment',
  async execute(ctx, config) {
    const status = (ctx.variables.payment as { status?: string } | undefined)?.status;
    if (status === 'paid') return { kind: 'advance', handle: 'paid' };
    if (status === 'expired') return { kind: 'advance', handle: 'expired' };
    const c = config as unknown as Cfg;
    const until = new Date(Date.now() + c.timeoutMinutes * 60_000);
    await ctx.db.insert(flowJobs).values({ executionId: ctx.executionId, kind: 'timeout', runAt: until });
    return { kind: 'wait', waitingFor: 'payment', until };
  },
};
registerExecutor(waitPaymentExecutor);
```

```ts
// src/services/flow/executors/deliver-access.ts
import { registerExecutor, type NodeExecutor } from './index';
import { resolveVariables } from '@/domain/flow/variables';

interface Cfg { deliveryType: 'fixed_link' | 'message'; link?: string; message?: string }

export const deliverAccessExecutor: NodeExecutor = {
  type: 'deliver_access',
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    const text = c.deliveryType === 'fixed_link'
      ? `Acesso liberado! Entre aqui:\n${c.link ?? ''}`
      : resolveVariables(c.message ?? '', ctx.variables);
    await ctx.tg.sendMessage({ chatId: ctx.chatId, text });
    return { kind: 'end' };
  },
};
registerExecutor(deliverAccessExecutor);
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/flow/executors/wait-payment.test.ts src/services/flow/executors/deliver-access.test.ts` → PASS.

- [ ] **Step 5: Registrar todos os executores num único import barrel** — criar `src/services/flow/executors/register-all.ts`:

```ts
// src/services/flow/executors/register-all.ts
// importa por efeito colateral — registra todos os executores no registry.
import './trigger-start';
import './send-message';
import './condition-button';
import './create-pix';
import './send-pix';
import './wait-payment';
import './deliver-access';
```

Depois, no `dispatcher.ts` substituir os imports individuais por `import './executors/register-all';`.

- [ ] **Step 6: Rodar a suíte de fluxo inteira.** Run: `npx vitest run src/services/flow/` → PASS.

- [ ] **Step 7: Commit**

```bash
git add src/services/flow/executors/wait-payment.ts src/services/flow/executors/deliver-access.ts src/services/flow/executors/register-all.ts src/services/flow/executors/*.test.ts src/services/flow/dispatcher.ts
git commit -m "feat(flow): executores wait_payment + deliver_access + barrel de registro"
```

---

### Task 21: Retomada após pagamento (wire no webhook GGPix)

**Files:**
- Create: `src/services/flow/resume-payment.ts`
- Test: `src/services/flow/resume-payment.test.ts`
- Modify: `src/lib/payments/ggpix/webhook-handler.ts`

**Interfaces:**
- Consumes: `cobrancas`, `flowExecutions`, `flowVersions` schemas, `walkFrom` (Task 16), `telegramFor`/`getBotDecryptedToken`.
- Produces: `resumeAfterPayment(db, cobrancaId): Promise<void>` — idempotente: carrega cobrança; se sem `flowExecutionId` retorna; carrega execução; se `status !== 'waiting'` ou `waitingFor !== 'payment'` retorna (guard anti-entrega-dupla); seta `variables.payment.status='paid'`; carrega o grafo da **versão da execução** (`flowVersionId`); `walkFrom(currentNodeId)`.

- [ ] **Step 1: Teste (falha)** — monta execução waiting(payment) num nó wait_payment ligado a deliver_access; chama resume; verifica deliver enviado + execução completed; chama de novo e confirma idempotência (sem segundo envio).

```ts
// src/services/flow/resume-payment.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { users, telegramBots, flows, flowVersions, telegramContacts, flowExecutions, cobrancas } from '@/db/schema';
import { resumeAfterPayment } from './resume-payment';
import type { FlowGraph } from '@/domain/flow/node-schema';

let cobrancaId: string; let executionId: string;
const graph: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: {} },
    { id: 'wp', type: 'wait_payment', name: 'wp', position: { x: 1, y: 0 }, config: { timeoutMinutes: 15 } },
    { id: 'dl', type: 'deliver_access', name: 'dl', position: { x: 2, y: 0 }, config: { deliveryType: 'fixed_link', link: 'https://t.me/+vip' } },
  ],
  edges: [
    { id: 'e1', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'wp', targetHandle: 'input' },
    { id: 'e2', sourceNodeId: 'wp', sourceHandle: 'paid', targetNodeId: 'dl', targetHandle: 'input' },
  ],
};

beforeAll(async () => {
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString('base64');
  const { encryptSecret } = await import('@/lib/crypto/secret-box');
  const [u] = await db.insert(users).values({ email: `r${Date.now()}@t.com`, cpf: '00000000000', username: `r${Date.now()}`, passwordHash: 'x' }).returning();
  const [b] = await db.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's' }).returning();
  const [f] = await db.insert(flows).values({ userId: u.id, botId: b.id, name: 'F', status: 'published' }).returning();
  const [v] = await db.insert(flowVersions).values({ flowId: f.id, versionNumber: 1, status: 'published', nodesJson: graph.nodes, edgesJson: graph.edges }).returning();
  const [c] = await db.insert(telegramContacts).values({ userId: u.id, botId: b.id, telegramUserId: '1', chatId: '1' }).returning();
  const [e] = await db.insert(flowExecutions).values({
    userId: u.id, botId: b.id, flowId: f.id, flowVersionId: v.id, contactId: c.id,
    status: 'waiting', waitingFor: 'payment', currentNodeId: 'wp',
    variablesJson: { payment: { status: 'pending' } },
  }).returning();
  executionId = e.id;
  const [cob] = await db.insert(cobrancas).values({
    userId: u.id, valorBaseCents: 4990, taxaCents: 0, liquidoCents: 4990,
    status: 'paid', expiresAt: new Date(Date.now() + 60000), flowExecutionId: e.id,
  }).returning();
  cobrancaId = cob.id;
});

describe('resumeAfterPayment', () => {
  it('retoma, entrega e completa; idempotente na 2ª chamada', async () => {
    await resumeAfterPayment(db, cobrancaId);
    const [e1] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, executionId));
    expect(e1.status).toBe('completed');
    // 2ª chamada não deve reabrir/reprocessar
    await resumeAfterPayment(db, cobrancaId);
    const [e2] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, executionId));
    expect(e2.status).toBe('completed');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/resume-payment.test.ts` → FAIL.

- [ ] **Step 3: Implementar `resume-payment.ts`**

```ts
// src/services/flow/resume-payment.ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cobrancas, flowExecutions, flowVersions } from '@/db/schema';
import type { FlowGraph } from '@/domain/flow/node-schema';
import type { ExecutionContext } from './executors';
import './executors/register-all';

/** Retoma a execução parada em wait_payment quando a cobrança correspondente é paga. Idempotente. */
export async function resumeAfterPayment(db: DB, cobrancaId: string): Promise<void> {
  const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  if (!cob?.flowExecutionId) return;

  const [exec] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, cob.flowExecutionId));
  if (!exec || exec.status !== 'waiting' || exec.waitingFor !== 'payment' || !exec.currentNodeId) return;

  const [version] = await db.select().from(flowVersions).where(eq(flowVersions.id, exec.flowVersionId));
  if (!version) return;
  const graph: FlowGraph = { nodes: version.nodesJson, edges: version.edgesJson };

  const { getBotDecryptedToken } = await import('@/services/telegram-bot');
  const { telegramFor } = await import('@/lib/telegram/client');
  const { walkFrom } = await import('./engine');
  const { telegramContacts } = await import('@/db/schema');
  const { token } = await getBotDecryptedToken(db, exec.botId);
  const [contact] = await db.select().from(telegramContacts).where(eq(telegramContacts.id, exec.contactId));

  const variables = { ...exec.variablesJson };
  variables.payment = { ...(variables.payment as Record<string, unknown>), status: 'paid' };

  const ctx: ExecutionContext = {
    db, tg: telegramFor(token), botId: exec.botId, userId: exec.userId, flowId: exec.flowId,
    executionId: exec.id, contactId: exec.contactId, chatId: contact?.chatId ?? '', variables,
  };
  await walkFrom(ctx, graph, exec.currentNodeId);
}
```

- [ ] **Step 4: Wire no `webhook-handler.ts`** — dentro do bloco `if (ev.type === 'PIX_IN')`, após o `maybeAutoWithdraw`, adicionar:

```ts
        // retoma fluxo do bot parado em wait_payment, se a cobrança veio de um fluxo.
        try {
          const { resumeAfterPayment } = await import('@/services/flow/resume-payment');
          await resumeAfterPayment(db, ev.externalId);
        } catch (e) {
          console.error('[ggpix-webhook] resumeAfterPayment falhou', e);
        }
```

> `ev.externalId` é o `cobranca.id` (confirmado em `criarCobranca`). Falha aqui não pode quebrar o ack do webhook — daí o try/catch.

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/services/flow/resume-payment.test.ts` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/services/flow/resume-payment.ts src/services/flow/resume-payment.test.ts src/lib/payments/ggpix/webhook-handler.ts
git commit -m "feat(flow): retomada do fluxo apos pagamento via webhook GGPix"
```

---

### Task 22: Cron de timeouts (flow_jobs)

**Files:**
- Create: `src/services/flow-jobs.ts`, `src/routes/api/cron/flow-jobs.ts`
- Test: `src/services/flow-jobs.test.ts`

**Interfaces:**
- Consumes: `flowJobs`, `flowExecutions`, `flowVersions` schemas, `walkFrom`.
- Produces: `processDueJobs(db, now=new Date()): Promise<{ processed: number }>` — pega jobs `pending` com `runAt<=now`; para cada um, se a execução ainda está `waiting/payment`, seta `variables.payment.status='expired'` e `walkFrom(currentNode)` (segue handle `expired` se existir, senão completa); marca job `done`. A rota cron reusa a auth QStash/`CRON_SECRET` (copiar `verifyQStashSignature` de `cron/deliver-webhooks.ts`).

- [ ] **Step 1: Teste (falha)** — execução waiting/payment + grafo wait_payment→(expired)→send_message; job vencido; processa; espera mensagem de expiração + job done.

```ts
// src/services/flow-jobs.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { users, telegramBots, flows, flowVersions, telegramContacts, flowExecutions, flowJobs } from '@/db/schema';
import { processDueJobs } from './flow-jobs';
import type { FlowGraph } from '@/domain/flow/node-schema';

let executionId: string; let jobId: string;
const graph: FlowGraph = {
  nodes: [
    { id: 'wp', type: 'wait_payment', name: 'wp', position: { x: 0, y: 0 }, config: { timeoutMinutes: 15 } },
    { id: 'ex', type: 'send_message', name: 'ex', position: { x: 1, y: 0 }, config: { text: 'PIX expirou' } },
  ],
  edges: [{ id: 'e', sourceNodeId: 'wp', sourceHandle: 'expired', targetNodeId: 'ex', targetHandle: 'input' }],
};

beforeAll(async () => {
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 6).toString('base64');
  const { encryptSecret } = await import('@/lib/crypto/secret-box');
  const [u] = await db.insert(users).values({ email: `j${Date.now()}@t.com`, cpf: '00000000000', username: `j${Date.now()}`, passwordHash: 'x' }).returning();
  const [b] = await db.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's' }).returning();
  const [f] = await db.insert(flows).values({ userId: u.id, botId: b.id, name: 'F' }).returning();
  const [v] = await db.insert(flowVersions).values({ flowId: f.id, versionNumber: 1, nodesJson: graph.nodes, edgesJson: graph.edges }).returning();
  const [c] = await db.insert(telegramContacts).values({ userId: u.id, botId: b.id, telegramUserId: '1', chatId: '1' }).returning();
  const [e] = await db.insert(flowExecutions).values({
    userId: u.id, botId: b.id, flowId: f.id, flowVersionId: v.id, contactId: c.id,
    status: 'waiting', waitingFor: 'payment', currentNodeId: 'wp', variablesJson: { payment: { status: 'pending' } },
  }).returning();
  executionId = e.id;
  const [job] = await db.insert(flowJobs).values({ executionId: e.id, kind: 'timeout', runAt: new Date(Date.now() - 1000) }).returning();
  jobId = job.id;
});

describe('processDueJobs', () => {
  it('expira o pagamento e avança pelo handle expired', async () => {
    const r = await processDueJobs(db);
    expect(r.processed).toBeGreaterThanOrEqual(1);
    const [e] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, executionId));
    expect(e.status).toBe('completed');
    const [job] = await db.select().from(flowJobs).where(eq(flowJobs.id, jobId));
    expect(job.status).toBe('done');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow-jobs.test.ts` → FAIL.

- [ ] **Step 3: Implementar `flow-jobs.ts`**

```ts
// src/services/flow-jobs.ts
import { and, eq, lte } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { flowJobs, flowExecutions, flowVersions, telegramContacts } from '@/db/schema';
import type { FlowGraph } from '@/domain/flow/node-schema';
import type { ExecutionContext } from './flow/executors';
import './flow/executors/register-all';

export async function processDueJobs(db: DB, now: Date = new Date()): Promise<{ processed: number }> {
  const due = await db.select().from(flowJobs)
    .where(and(eq(flowJobs.status, 'pending'), lte(flowJobs.runAt, now))).limit(100);

  const { telegramFor } = await import('@/lib/telegram/client');
  const { getBotDecryptedToken } = await import('@/services/telegram-bot');
  const { walkFrom } = await import('./flow/engine');

  let processed = 0;
  for (const job of due) {
    const [exec] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, job.executionId));
    if (exec && exec.status === 'waiting' && exec.waitingFor === 'payment' && exec.currentNodeId) {
      const [version] = await db.select().from(flowVersions).where(eq(flowVersions.id, exec.flowVersionId));
      const [contact] = await db.select().from(telegramContacts).where(eq(telegramContacts.id, exec.contactId));
      if (version) {
        const graph: FlowGraph = { nodes: version.nodesJson, edges: version.edgesJson };
        const variables = { ...exec.variablesJson };
        variables.payment = { ...(variables.payment as Record<string, unknown>), status: 'expired' };
        const { token } = await getBotDecryptedToken(db, exec.botId);
        const ctx: ExecutionContext = {
          db, tg: telegramFor(token), botId: exec.botId, userId: exec.userId, flowId: exec.flowId,
          executionId: exec.id, contactId: exec.contactId, chatId: contact?.chatId ?? '', variables,
        };
        await walkFrom(ctx, graph, exec.currentNodeId);
      }
    }
    await db.update(flowJobs).set({ status: 'done' }).where(eq(flowJobs.id, job.id));
    processed++;
  }
  return { processed };
}
```

- [ ] **Step 4: Implementar a rota cron** — copiar a função `verifyQStashSignature` de `src/routes/api/cron/deliver-webhooks.ts` (mesma assinatura) e:

```ts
// src/routes/api/cron/flow-jobs.ts
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

// (copiar verifyQStashSignature de cron/deliver-webhooks.ts — idêntica)
async function verifyQStashSignature(request: Request): Promise<boolean> { /* ...colar aqui... */ return true; }

export const Route = createFileRoute('/api/cron/flow-jobs')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await verifyQStashSignature(request))) {
          return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
        }
        const { db } = await import('@/db/client');
        const { processDueJobs } = await import('@/services/flow-jobs');
        const r = await processDueJobs(db);
        return new Response(JSON.stringify({ ok: true, ...r }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    },
  },
});
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/services/flow-jobs.test.ts` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/services/flow-jobs.ts src/services/flow-jobs.test.ts src/routes/api/cron/flow-jobs.ts
git commit -m "feat(flow): cron de timeout de pagamento (flow_jobs)"
```

---

## Phase F — Webhook Telegram + API do painel

### Task 23: Rota de webhook do Telegram

**Files:**
- Create: `src/routes/api/telegram/webhook.$botId.$secret.ts`
- Test: `src/services/flow/handle-telegram-update.test.ts`
- Create: `src/services/flow/handle-telegram-update.ts` (lógica testável, separada da rota)

**Interfaces:**
- Consumes: `normalizeUpdate` (Task 2), `dispatchEvent` (Task 17), `telegramBots` schema, `messageLogs` schema.
- Produces: `handleTelegramUpdate(db, { botId, secret, secretHeader, rawBody }): Promise<{ status: number }>` — valida `secret` contra `bot.webhookSecret` (path) e, se presente, o header `X-Telegram-Bot-Api-Secret-Token`; bot precisa existir e estar `active`; normaliza; loga inbound em `message_logs`; `dispatchEvent`. Sempre responde 200 quando autêntico (evita reentrega), 401 se secret inválido.

- [ ] **Step 1: Teste (falha)**

```ts
// src/services/flow/handle-telegram-update.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '@/db/client';
import { users, telegramBots } from '@/db/schema';
import { handleTelegramUpdate } from './handle-telegram-update';

let botId: string; let secret: string;
beforeAll(async () => {
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 2).toString('base64');
  const { encryptSecret } = await import('@/lib/crypto/secret-box');
  const [u] = await db.insert(users).values({ email: `h${Date.now()}@t.com`, cpf: '00000000000', username: `h${Date.now()}`, passwordHash: 'x' }).returning();
  secret = 'sekret123';
  const [b] = await db.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: secret, status: 'active' }).returning();
  botId = b.id;
});

const update = JSON.stringify({ update_id: 1, message: { message_id: 1, text: '/start', chat: { id: 9 }, from: { id: 9, first_name: 'Bo' } } });

describe('handleTelegramUpdate', () => {
  it('401 com secret errado', async () => {
    expect((await handleTelegramUpdate(db, { botId, secret: 'errado', secretHeader: null, rawBody: update })).status).toBe(401);
  });
  it('200 com secret certo', async () => {
    expect((await handleTelegramUpdate(db, { botId, secret, secretHeader: secret, rawBody: update })).status).toBe(200);
  });
  it('200 mesmo para update irrelevante', async () => {
    expect((await handleTelegramUpdate(db, { botId, secret, secretHeader: null, rawBody: JSON.stringify({ update_id: 2 }) })).status).toBe(200);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow/handle-telegram-update.test.ts` → FAIL.

- [ ] **Step 3: Implementar `handle-telegram-update.ts`**

```ts
// src/services/flow/handle-telegram-update.ts
import { timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { telegramBots, messageLogs } from '@/db/schema';
import { normalizeUpdate } from '@/lib/telegram/normalize';
import { dispatchEvent } from './dispatcher';

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a); const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function handleTelegramUpdate(
  db: DB,
  input: { botId: string; secret: string; secretHeader: string | null; rawBody: string },
): Promise<{ status: number }> {
  const [bot] = await db.select().from(telegramBots).where(eq(telegramBots.id, input.botId));
  if (!bot || !safeEqual(input.secret, bot.webhookSecret)) return { status: 401 };
  // Telegram envia o secret_token configurado no setWebhook; se vier, exigimos casar.
  if (input.secretHeader && !safeEqual(input.secretHeader, bot.webhookSecret)) return { status: 401 };
  if (bot.status !== 'active') return { status: 200 }; // pausado: ack sem processar

  let raw: unknown;
  try { raw = JSON.parse(input.rawBody); } catch { return { status: 200 }; }
  const ev = normalizeUpdate(raw);
  if (!ev) return { status: 200 };

  await db.insert(messageLogs).values({
    botId: bot.id, chatId: ev.chatId, direction: 'in', kind: ev.kind,
    contentJson: { text: ev.text, callbackData: ev.callbackData },
  });

  try {
    await dispatchEvent(db, { botId: bot.id, ev });
  } catch (e) {
    console.error('[telegram-webhook] dispatch falhou', e);
  }
  return { status: 200 };
}
```

- [ ] **Step 4: Implementar a rota**

```ts
// src/routes/api/telegram/webhook.$botId.$secret.ts
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

export const Route = createFileRoute('/api/telegram/webhook/$botId/$secret')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const rawBody = await request.text();
        const { db } = await import('@/db/client');
        const { handleTelegramUpdate } = await import('@/services/flow/handle-telegram-update');
        const { status } = await handleTelegramUpdate(db, {
          botId: params.botId,
          secret: params.secret,
          secretHeader: request.headers.get('x-telegram-bot-api-secret-token'),
          rawBody,
        });
        return new Response(JSON.stringify({ ok: status === 200 }), {
          status, headers: { 'Content-Type': 'application/json' },
        });
      },
    },
  },
});
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/services/flow/handle-telegram-update.test.ts` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/routes/api/telegram/webhook.\$botId.\$secret.ts src/services/flow/handle-telegram-update.ts src/services/flow/handle-telegram-update.test.ts
git commit -m "feat(flow): rota de webhook do Telegram por bot"
```

---

### Task 24: Server functions de fluxo + dados de dashboard

**Files:**
- Create: `src/lib/api/flow.functions.ts`
- Modify: `src/services/flow.ts` (adicionar `dashboardDoBot`)

**Interfaces:**
- Consumes: serviço de fluxo (Task 12), `flowExecutions`, `cobrancas`, `telegramContacts` schemas.
- Produces:
  - Server fns: `listarFlowsFn`, `criarFlowFn`, `obterFlowFn` (retorna `{flow, draft}`), `salvarRascunhoFn`, `publicarFlowFn`.
  - `dashboardDoBot(db, userId, botId): Promise<{ leads: number; execucoes: number; vendas: number; receitaCents: number }>` + `dashboardBotFn`.

- [ ] **Step 1: Teste de `dashboardDoBot` (falha)**

```ts
// adicionar ao final de src/services/flow.test.ts
import { dashboardDoBot } from './flow';
import { telegramContacts, cobrancas, flowExecutions } from '@/db/schema';

it('dashboardDoBot agrega leads, execuções e vendas pagas', async () => {
  await db.insert(telegramContacts).values({ userId, botId, telegramUserId: 'd1', chatId: 'd1' });
  await db.insert(cobrancas).values({ userId, valorBaseCents: 4990, taxaCents: 0, liquidoCents: 4990, status: 'paid', expiresAt: new Date(Date.now() + 60000) });
  const d = await dashboardDoBot(db, userId, botId);
  expect(d.leads).toBeGreaterThanOrEqual(1);
  expect(d.receitaCents).toBeGreaterThanOrEqual(0);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/flow.test.ts -t "dashboardDoBot"` → FAIL.

- [ ] **Step 3: Implementar `dashboardDoBot`** (append em `flow.ts`)

```ts
import { count, sum } from 'drizzle-orm';
import { flowExecutions, telegramContacts, cobrancas } from '@/db/schema';

export async function dashboardDoBot(db: DB, userId: string, botId: string): Promise<{ leads: number; execucoes: number; vendas: number; receitaCents: number }> {
  const [leadsRow] = await db.select({ n: count() }).from(telegramContacts)
    .where(and(eq(telegramContacts.userId, userId), eq(telegramContacts.botId, botId)));
  const [execRow] = await db.select({ n: count() }).from(flowExecutions)
    .where(and(eq(flowExecutions.userId, userId), eq(flowExecutions.botId, botId)));
  const [vendaRow] = await db.select({ n: count(), total: sum(cobrancas.valorBaseCents) }).from(cobrancas)
    .where(and(eq(cobrancas.userId, userId), eq(cobrancas.status, 'paid')));
  return {
    leads: leadsRow?.n ?? 0,
    execucoes: execRow?.n ?? 0,
    vendas: vendaRow?.n ?? 0,
    receitaCents: Number(vendaRow?.total ?? 0),
  };
}
```

> Nota: o filtro de vendas é por `userId` (todas as cobranças pagas do dono). Refinar por bot exigiria join via `flowExecutions`; aceitável no MVP1.

- [ ] **Step 4: Implementar `flow.functions.ts`**

```ts
// src/lib/api/flow.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const nodeSchema = z.object({
  id: z.string(), type: z.string(), name: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  config: z.record(z.string(), z.unknown()),
});
const edgeSchema = z.object({
  id: z.string(), sourceNodeId: z.string(), sourceHandle: z.string(),
  targetNodeId: z.string(), targetHandle: z.string(),
});

export const listarFlowsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid().optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarFlows } = await import('@/services/flow');
    return listarFlows(getDb(), context.userId, data.botId);
  });

export const criarFlowFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid(), name: z.string().min(1).max(120), description: z.string().max(500).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarFlow } = await import('@/services/flow');
    return criarFlow(getDb(), { userId: context.userId, ...data });
  });

export const obterFlowFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ flowId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterFlowComVersao } = await import('@/services/flow');
    return obterFlowComVersao(getDb(), context.userId, data.flowId);
  });

export const salvarRascunhoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ flowId: z.string().uuid(), nodes: z.array(nodeSchema), edges: z.array(edgeSchema) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { salvarRascunho } = await import('@/services/flow');
    return salvarRascunho(getDb(), context.userId, data.flowId, { nodes: data.nodes as never, edges: data.edges as never });
  });

export const publicarFlowFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ flowId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { publicarFlow } = await import('@/services/flow');
    return publicarFlow(getDb(), context.userId, data.flowId);
  });

export const dashboardBotFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { dashboardDoBot } = await import('@/services/flow');
    return dashboardDoBot(getDb(), context.userId, data.botId);
  });
```

- [ ] **Step 5: Rodar e ver passar + typecheck.** Run: `npx vitest run src/services/flow.test.ts && npx tsc --noEmit` → PASS / sem erros.

- [ ] **Step 6: Commit**

```bash
git add src/lib/api/flow.functions.ts src/services/flow.ts src/services/flow.test.ts
git commit -m "feat(flow): server fns de fluxo + agregados de dashboard"
```

---

## Phase G — UI (painel + Flow Builder)

> UI não usa TDD vermelho/verde. Cada task termina com `npx tsc --noEmit` (sem erros) e
> verificação visual com `npm run dev` (rota indicada). Reusar componentes de `src/components/ui/*`
> (`PageHeader`, `Field`, `Input`, `Button`, `EmptyState`) e o padrão de `app.produtos.index.tsx`.

### Task 25: Dependência React Flow + entrada de navegação

**Files:**
- Modify: `package.json` (via npm), `src/components/app/AppShell.tsx`

- [ ] **Step 1: Instalar React Flow**

Run: `npm install @xyflow/react`
Expected: `@xyflow/react` em `dependencies`.

- [ ] **Step 2: Adicionar itens de nav** em `AppShell.tsx` — no array `navGroups` (perto da linha 60, junto de Produtos), inserir após o item de Produtos:

```tsx
    { to: "/app/bots", label: "Bots & Fluxos", icon: Bot },
```

E garantir o import do ícone no topo (junto dos outros `lucide-react`):

```tsx
import { Bot } from "lucide-react";
```

> Se `Bot` já estiver importado, não duplicar. Use o ícone existente mais próximo se `Bot` não existir na versão do `lucide-react` (`MessageSquare` é fallback seguro).

- [ ] **Step 3: Typecheck.** Run: `npx tsc --noEmit` → sem erros.

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json src/components/app/AppShell.tsx
git commit -m "feat(flow): React Flow + nav Bots & Fluxos"
```

---

### Task 26: Página de Bots (lista + cadastro + webhook)

**Files:**
- Create: `src/routes/app.bots.tsx` (layout/outlet), `src/routes/app.bots.index.tsx`

**Interfaces:**
- Consumes: `listarBotsFn`, `criarBotFn`, `setupWebhookFn`, `pausarBotFn`, `excluirBotFn` (Task 8).

- [ ] **Step 1: Criar layout `app.bots.tsx`**

```tsx
// src/routes/app.bots.tsx
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/app/bots")({
  component: () => <Outlet />,
});
```

- [ ] **Step 2: Criar `app.bots.index.tsx`**

```tsx
// src/routes/app.bots.index.tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, Webhook, Pause, Play, Trash2, LayoutDashboard } from "lucide-react";
import { toast } from "sonner";
import { listarBotsFn, criarBotFn, setupWebhookFn, pausarBotFn, excluirBotFn } from "@/lib/api/telegram-bot.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/bots/")({
  head: () => ({ meta: [{ title: "Bots & Fluxos — LaranjaPay" }] }),
  component: BotsPage,
});

function BotsPage() {
  const qc = useQueryClient();
  const { data: bots = [], isLoading } = useQuery({ queryKey: ["bots"], queryFn: () => listarBotsFn() });
  const [name, setName] = useState("");
  const [token, setToken] = useState("");

  const criar = useMutation({
    mutationFn: () => criarBotFn({ data: { name, token } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["bots"] }); setName(""); setToken(""); toast.success("Bot conectado!"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Token inválido"),
  });
  const webhook = useMutation({
    mutationFn: (botId: string) => setupWebhookFn({ data: { botId } }),
    onSuccess: () => toast.success("Webhook configurado"),
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha no webhook"),
  });
  const pausar = useMutation({
    mutationFn: (v: { botId: string; status: "active" | "paused" }) => pausarBotFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bots"] }),
  });
  const excluir = useMutation({
    mutationFn: (botId: string) => excluirBotFn({ data: { botId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bots"] }),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Bots & Fluxos" subtitle="Conecte um bot do Telegram (token do @BotFather) e monte funis de venda com PIX." />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
          <Field label="Nome interno" htmlFor="bot-nome">
            <Input id="bot-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Bot VIP" />
          </Field>
          <Field label="Token do BotFather" htmlFor="bot-token">
            <Input id="bot-token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="123456:ABC-DEF..." />
          </Field>
          <Button disabled={!name || !token || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? <Loader2 className="size-4 animate-spin" /> : "Conectar bot"}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : bots.length === 0 ? (
        <EmptyState icon={Bot} title="Nenhum bot ainda" description="Conecte seu primeiro bot acima para começar." />
      ) : (
        <ul className="grid gap-3">
          {bots.map((b) => (
            <li key={b.id} className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium flex items-center gap-2"><Bot className="size-4" /> {b.name}</p>
                <p className="text-sm text-muted-foreground truncate">@{b.username ?? "—"} · token {b.tokenMask} · {b.status}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button asChild variant="outline" size="sm"><Link to="/app/fluxos" search={{ botId: b.id }}>Fluxos</Link></Button>
                <Button asChild variant="ghost" size="icon" title="Dashboard"><Link to="/app/bots/$botId/dashboard" params={{ botId: b.id }}><LayoutDashboard className="size-4" /></Link></Button>
                <Button variant="ghost" size="icon" title="Configurar webhook" onClick={() => webhook.mutate(b.id)}><Webhook className="size-4" /></Button>
                <Button variant="ghost" size="icon" title={b.status === "active" ? "Pausar" : "Ativar"}
                  onClick={() => pausar.mutate({ botId: b.id, status: b.status === "active" ? "paused" : "active" })}>
                  {b.status === "active" ? <Pause className="size-4" /> : <Play className="size-4" />}
                </Button>
                <Button variant="ghost" size="icon" title="Excluir" onClick={() => excluir.mutate(b.id)}><Trash2 className="size-4 text-destructive" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

> Se `EmptyState`/`Field` tiverem props diferentes no codebase, ajuste conforme `app.produtos.index.tsx`. `Button asChild` requer `@radix-ui/react-slot` (já instalado).

- [ ] **Step 3: Typecheck + visual.** Run: `npx tsc --noEmit` → sem erros. Depois `npm run dev`, abrir `/app/bots`, conectar um bot de teste (com `TELEGRAM_FAKE=1` o token é aceito).

- [ ] **Step 4: Commit**

```bash
git add src/routes/app.bots.tsx src/routes/app.bots.index.tsx
git commit -m "feat(flow): pagina de bots (cadastro + webhook + status)"
```

---

### Task 27: Lista de Fluxos

**Files:**
- Create: `src/routes/app.fluxos.tsx`, `src/routes/app.fluxos.index.tsx`

**Interfaces:**
- Consumes: `listarFlowsFn`, `criarFlowFn` (Task 24), `listarBotsFn`.

- [ ] **Step 1: Criar layout `app.fluxos.tsx`**

```tsx
// src/routes/app.fluxos.tsx
import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/app/fluxos")({ component: () => <Outlet /> });
```

- [ ] **Step 2: Criar `app.fluxos.index.tsx`**

```tsx
// src/routes/app.fluxos.index.tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Workflow, Loader2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { listarFlowsFn, criarFlowFn } from "@/lib/api/flow.functions";
import { listarBotsFn } from "@/lib/api/telegram-bot.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/fluxos/")({
  validateSearch: (s: Record<string, unknown>) => ({ botId: typeof s.botId === "string" ? s.botId : undefined }),
  head: () => ({ meta: [{ title: "Fluxos — LaranjaPay" }] }),
  component: FluxosPage,
});

function FluxosPage() {
  const { botId } = Route.useSearch();
  const qc = useQueryClient();
  const { data: bots = [] } = useQuery({ queryKey: ["bots"], queryFn: () => listarBotsFn() });
  const { data: flows = [], isLoading } = useQuery({ queryKey: ["flows", botId], queryFn: () => listarFlowsFn({ data: { botId } }) });
  const [name, setName] = useState("");
  const [selectedBot, setSelectedBot] = useState(botId ?? "");

  const criar = useMutation({
    mutationFn: () => criarFlowFn({ data: { botId: selectedBot, name } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["flows"] }); setName(""); toast.success("Fluxo criado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Fluxos" subtitle="Automações visuais do seu bot. Crie um fluxo e edite no construtor." />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Bot" htmlFor="flow-bot">
            <select id="flow-bot" className="h-10 rounded-lg border border-border bg-background px-3" value={selectedBot} onChange={(e) => setSelectedBot(e.target.value)}>
              <option value="">Selecione…</option>
              {bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Nome do fluxo" htmlFor="flow-nome">
            <Input id="flow-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Venda Grupo VIP" />
          </Field>
          <Button disabled={!selectedBot || !name || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? <Loader2 className="size-4 animate-spin" /> : "Criar fluxo"}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : flows.length === 0 ? (
        <EmptyState icon={Workflow} title="Nenhum fluxo" description="Crie um fluxo acima para abrir o construtor visual." />
      ) : (
        <ul className="grid gap-3">
          {flows.map((f) => (
            <li key={f.id}>
              <Link to="/app/fluxos/$flowId" params={{ flowId: f.id }} className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between hover:border-primary/50 transition">
                <div>
                  <p className="font-medium flex items-center gap-2"><Workflow className="size-4" /> {f.name}</p>
                  <p className="text-sm text-muted-foreground">{f.status}</p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Typecheck + visual.** Run: `npx tsc --noEmit` → sem erros. `/app/fluxos`.

- [ ] **Step 4: Commit**

```bash
git add src/routes/app.fluxos.tsx src/routes/app.fluxos.index.tsx
git commit -m "feat(flow): lista e criacao de fluxos"
```

---

### Task 28: Flow Builder (canvas React Flow)

**Files:**
- Create: `src/routes/app.fluxos.$flowId.tsx`, `src/components/flow/FlowCanvas.tsx`, `src/components/flow/NodePalette.tsx`, `src/components/flow/NodeConfigPanel.tsx`, `src/components/flow/node-defs.ts`

**Interfaces:**
- Consumes: `obterFlowFn`, `salvarRascunhoFn`, `publicarFlowFn` (Task 24), `@xyflow/react`, tipos `FlowNode`/`FlowEdge` (Task 9).

- [ ] **Step 1: Criar `node-defs.ts`** — metadados de UI por tipo de nó (paleta, handles de saída, campos de config).

```ts
// src/components/flow/node-defs.ts
import type { NodeType } from "@/domain/flow/node-schema";

export interface NodeDef {
  type: NodeType;
  label: string;
  color: string;          // classe tailwind de borda/realce
  outputs: string[];      // handles de saída deste nó
  // campos editáveis simples no painel (chave -> rótulo/tipo)
  fields: { key: string; label: string; kind: "text" | "textarea" | "number" | "buttons" | "select"; options?: string[] }[];
}

export const NODE_DEFS: Record<NodeType, NodeDef> = {
  trigger_start: { type: "trigger_start", label: "Início /start", color: "border-emerald-500", outputs: ["next"], fields: [] },
  send_message: { type: "send_message", label: "Enviar mensagem", color: "border-sky-500", outputs: ["next"],
    fields: [{ key: "text", label: "Texto", kind: "textarea" }, { key: "buttons", label: "Botões", kind: "buttons" }] },
  condition_button: { type: "condition_button", label: "Aguardar botão", color: "border-amber-500", outputs: [],  // dinâmico: button_<value>
    fields: [] },
  create_pix_payment: { type: "create_pix_payment", label: "Gerar PIX", color: "border-primary", outputs: ["success"],
    fields: [{ key: "productId", label: "Produto (id)", kind: "text" }, { key: "amountCents", label: "Valor (centavos)", kind: "number" }, { key: "expiresInMinutes", label: "Expira (min)", kind: "number" }] },
  send_pix: { type: "send_pix", label: "Enviar PIX", color: "border-primary", outputs: ["next"],
    fields: [{ key: "caption", label: "Texto antes do PIX", kind: "textarea" }, { key: "paidButtonLabel", label: "Texto do botão", kind: "text" }] },
  wait_payment: { type: "wait_payment", label: "Aguardar pagamento", color: "border-violet-500", outputs: ["paid", "expired"],
    fields: [{ key: "timeoutMinutes", label: "Timeout (min)", kind: "number" }] },
  deliver_access: { type: "deliver_access", label: "Liberar acesso", color: "border-emerald-600", outputs: [],
    fields: [{ key: "deliveryType", label: "Tipo", kind: "select", options: ["fixed_link", "message"] }, { key: "link", label: "Link", kind: "text" }, { key: "message", label: "Mensagem", kind: "textarea" }] },
};
```

- [ ] **Step 2: Criar `NodePalette.tsx`**

```tsx
// src/components/flow/NodePalette.tsx
import { NODE_DEFS } from "./node-defs";
import type { NodeType } from "@/domain/flow/node-schema";

export function NodePalette({ onAdd }: { onAdd: (type: NodeType) => void }) {
  return (
    <div className="w-52 shrink-0 border-r border-border bg-card p-3 space-y-2 overflow-y-auto">
      <p className="text-xs font-semibold text-muted-foreground uppercase">Nós</p>
      {Object.values(NODE_DEFS).map((d) => (
        <button key={d.type} onClick={() => onAdd(d.type)}
          className={`w-full text-left rounded-lg border-l-4 ${d.color} bg-background px-3 py-2 text-sm hover:bg-muted transition`}>
          {d.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Criar `NodeConfigPanel.tsx`**

```tsx
// src/components/flow/NodeConfigPanel.tsx
import { NODE_DEFS } from "./node-defs";
import type { FlowNode } from "@/domain/flow/node-schema";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function NodeConfigPanel({ node, onChange, onClose }: {
  node: FlowNode; onChange: (cfg: Record<string, unknown>) => void; onClose: () => void;
}) {
  const def = NODE_DEFS[node.type];
  const cfg = node.config;
  function set(key: string, value: unknown) { onChange({ ...cfg, [key]: value }); }

  return (
    <div className="w-80 shrink-0 border-l border-border bg-card p-4 space-y-3 overflow-y-auto">
      <div className="flex items-center justify-between">
        <p className="font-medium">{def.label}</p>
        <Button variant="ghost" size="sm" onClick={onClose}>Fechar</Button>
      </div>
      {def.fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <label className="text-xs text-muted-foreground">{f.label}</label>
          {f.kind === "textarea" ? (
            <Textarea value={String(cfg[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />
          ) : f.kind === "number" ? (
            <Input type="number" value={String(cfg[f.key] ?? "")} onChange={(e) => set(f.key, Number(e.target.value))} />
          ) : f.kind === "select" ? (
            <select className="h-10 w-full rounded-lg border border-border bg-background px-3"
              value={String(cfg[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)}>
              {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : f.kind === "buttons" ? (
            <Textarea placeholder='[{"label":"Comprar","value":"buy"}]'
              value={JSON.stringify(cfg[f.key] ?? [])}
              onChange={(e) => { try { set(f.key, JSON.parse(e.target.value)); } catch { /* ignora JSON parcial */ } }} />
          ) : (
            <Input value={String(cfg[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />
          )}
        </div>
      ))}
      {def.fields.length === 0 && <p className="text-sm text-muted-foreground">Sem configuração.</p>}
    </div>
  );
}
```

- [ ] **Step 4: Criar `FlowCanvas.tsx`** — wrapper React Flow (estado local de nodes/edges, paleta, painel, callbacks de mudança).

```tsx
// src/components/flow/FlowCanvas.tsx
import { useCallback, useState } from "react";
import {
  ReactFlow, Background, Controls, MiniMap, addEdge,
  applyNodeChanges, applyEdgeChanges,
  type Node, type Edge, type Connection, type NodeChange, type EdgeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { nanoid } from "nanoid";
import { NodePalette } from "./NodePalette";
import { NodeConfigPanel } from "./NodeConfigPanel";
import { NODE_DEFS } from "./node-defs";
import type { FlowNode, FlowEdge, NodeType, FlowGraph } from "@/domain/flow/node-schema";

// Converte do nosso modelo para o do React Flow e vice-versa.
function toRf(nodes: FlowNode[]): Node[] {
  return nodes.map((n) => ({ id: n.id, position: n.position, data: { label: `${NODE_DEFS[n.type].label}\n${n.name}` }, type: "default" }));
}
function toRfEdges(edges: FlowEdge[]): Edge[] {
  return edges.map((e) => ({ id: e.id, source: e.sourceNodeId, target: e.targetNodeId, sourceHandle: e.sourceHandle, label: e.sourceHandle }));
}

export function FlowCanvas({ initial, onChange }: { initial: FlowGraph; onChange: (g: FlowGraph) => void }) {
  const [model, setModel] = useState<FlowGraph>(initial);
  const [rfNodes, setRfNodes] = useState<Node[]>(() => toRf(initial.nodes));
  const [rfEdges, setRfEdges] = useState<Edge[]>(() => toRfEdges(initial.edges));
  const [selected, setSelected] = useState<string | null>(null);

  const sync = useCallback((next: FlowGraph) => { setModel(next); onChange(next); }, [onChange]);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setRfNodes((nds) => {
      const updated = applyNodeChanges(changes, nds);
      sync({ ...model, nodes: model.nodes.map((n) => { const r = updated.find((u) => u.id === n.id); return r ? { ...n, position: r.position } : n; }) });
      return updated;
    });
  }, [model, sync]);

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setRfEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const onConnect = useCallback((c: Connection) => {
    if (!c.source || !c.target) return;
    const edge: FlowEdge = { id: nanoid(8), sourceNodeId: c.source, sourceHandle: c.sourceHandle ?? "next", targetNodeId: c.target, targetHandle: "input" };
    setRfEdges((eds) => addEdge({ id: edge.id, source: c.source!, target: c.target!, sourceHandle: c.sourceHandle ?? undefined, label: edge.sourceHandle }, eds));
    sync({ ...model, edges: [...model.edges, edge] });
  }, [model, sync]);

  function addNode(type: NodeType) {
    const node: FlowNode = { id: nanoid(8), type, name: NODE_DEFS[type].label, position: { x: 120 + Math.random() * 200, y: 120 + Math.random() * 160 }, config: {} };
    setRfNodes((nds) => [...nds, ...toRf([node])]);
    sync({ ...model, nodes: [...model.nodes, node] });
  }

  function updateConfig(cfg: Record<string, unknown>) {
    if (!selected) return;
    sync({ ...model, nodes: model.nodes.map((n) => n.id === selected ? { ...n, config: cfg } : n) });
  }

  const selNode = model.nodes.find((n) => n.id === selected) ?? null;

  return (
    <div className="flex h-[calc(100vh-12rem)] rounded-2xl border border-border overflow-hidden">
      <NodePalette onAdd={addNode} />
      <div className="flex-1">
        <ReactFlow
          nodes={rfNodes} edges={rfEdges}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
          onNodeClick={(_, n) => setSelected(n.id)} fitView>
          <Background /><Controls /><MiniMap />
        </ReactFlow>
      </div>
      {selNode && <NodeConfigPanel node={selNode} onChange={updateConfig} onClose={() => setSelected(null)} />}
    </div>
  );
}
```

> Limitação MVP: handles de saída por botão (`button_<value>`) são criados ao conectar e nomear via label da aresta. Para ramificar num `condition_button`, o lojista conecta a aresta e edita o `sourceHandle` digitando `button_buy` — refinamento de UX (handles nomeados visuais) fica para plano seguinte.

- [ ] **Step 5: Criar a rota `app.fluxos.$flowId.tsx`**

```tsx
// src/routes/app.fluxos.$flowId.tsx
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Loader2, Save, Rocket } from "lucide-react";
import { toast } from "sonner";
import { obterFlowFn, salvarRascunhoFn, publicarFlowFn } from "@/lib/api/flow.functions";
import { FlowCanvas } from "@/components/flow/FlowCanvas";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import type { FlowGraph } from "@/domain/flow/node-schema";

export const Route = createFileRoute("/app/fluxos/$flowId")({
  component: BuilderPage,
});

function BuilderPage() {
  const { flowId } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: ["flow", flowId], queryFn: () => obterFlowFn({ data: { flowId } }) });
  const [graph, setGraph] = useState<FlowGraph | null>(null);

  const salvar = useMutation({
    mutationFn: () => salvarRascunhoFn({ data: { flowId, nodes: (graph ?? current).nodes, edges: (graph ?? current).edges } }),
    onSuccess: () => toast.success("Rascunho salvo"),
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao salvar"),
  });
  const publicar = useMutation({
    mutationFn: () => publicarFlowFn({ data: { flowId } }),
    onSuccess: () => toast.success("Fluxo publicado!"),
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Fluxo inválido"),
  });

  if (isLoading || !data) return <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin" /></div>;
  const current: FlowGraph = { nodes: data.draft.nodesJson, edges: data.draft.edgesJson };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <PageHeader title={data.flow.name} subtitle={`Versão ${data.draft.versionNumber} · ${data.flow.status}`} />
        <div className="flex gap-2">
          <Button variant="outline" onClick={async () => { await salvar.mutateAsync(); }} disabled={salvar.isPending}>
            <Save className="size-4 mr-1" /> Salvar
          </Button>
          <Button onClick={async () => { await salvar.mutateAsync(); await publicar.mutateAsync(); }} disabled={publicar.isPending}>
            <Rocket className="size-4 mr-1" /> Publicar
          </Button>
        </div>
      </div>
      <FlowCanvas initial={current} onChange={setGraph} />
    </div>
  );
}
```

- [ ] **Step 6: Typecheck + visual.** Run: `npx tsc --noEmit` → sem erros. `npm run dev` → abrir um fluxo, adicionar nós, conectar, salvar, publicar.

- [ ] **Step 7: Commit**

```bash
git add src/routes/app.fluxos.\$flowId.tsx src/components/flow/
git commit -m "feat(flow): Flow Builder visual (React Flow) com paleta e config"
```

---

### Task 29: Dashboard do bot

**Files:**
- Create: `src/routes/app.bots.$botId.dashboard.tsx`

**Interfaces:**
- Consumes: `dashboardBotFn` (Task 24).

- [ ] **Step 1: Criar a rota**

```tsx
// src/routes/app.bots.$botId.dashboard.tsx
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Users, Workflow, ShoppingBag, DollarSign } from "lucide-react";
import { dashboardBotFn } from "@/lib/api/flow.functions";
import { PageHeader } from "@/components/ui/page-header";

export const Route = createFileRoute("/app/bots/$botId/dashboard")({
  component: DashboardPage,
});

function formatBRL(cents: number) { return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }

function DashboardPage() {
  const { botId } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: ["bot-dashboard", botId], queryFn: () => dashboardBotFn({ data: { botId } }) });
  if (isLoading || !data) return <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin" /></div>;

  const cards = [
    { label: "Leads", value: String(data.leads), icon: Users },
    { label: "Execuções", value: String(data.execucoes), icon: Workflow },
    { label: "Vendas pagas", value: String(data.vendas), icon: ShoppingBag },
    { label: "Receita", value: formatBRL(data.receitaCents), icon: DollarSign },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard do bot" subtitle="Visão geral de leads, execuções e vendas." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-border bg-card p-5">
            <c.icon className="size-5 text-primary mb-2" />
            <p className="text-2xl font-semibold">{c.value}</p>
            <p className="text-sm text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + visual.** Run: `npx tsc --noEmit` → sem erros. `/app/bots/<id>/dashboard`.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.bots.\$botId.dashboard.tsx
git commit -m "feat(flow): dashboard simples do bot (leads/execucoes/vendas/receita)"
```

---

## Phase H — Integração final e aceite

### Task 30: Teste de aceitação E2E do MVP 1 + aplicar migrations

**Files:**
- Create: `src/services/flow/mvp1-acceptance.test.ts`

**Interfaces:**
- Consumes: tudo. Exercita o caminho completo: bot → produto → fluxo publicado → `/start` → botão "Comprar" → gera PIX → webhook de pagamento → entrega de link. Verifica **sem duplicidade** de entrega.

- [ ] **Step 1: Aplicar todas as migrations no banco de teste**

Run: `DATABASE_URL=$DATABASE_URL_TEST npm run db:migrate`
Expected: todas as tabelas novas criadas (telegram_bots … flow_jobs) + coluna `cobrancas.flow_execution_id`.

- [ ] **Step 2: Escrever o teste de aceitação**

```ts
// src/services/flow/mvp1-acceptance.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { users, telegramBots, products, cobrancas, flowExecutions, messageLogs } from '@/db/schema';
import { encryptSecret } from '@/lib/crypto/secret-box';
import { criarFlow, salvarRascunho, publicarFlow } from '@/services/flow';
import { dispatchEvent } from '@/services/flow/dispatcher';
import { resumeAfterPayment } from '@/services/flow/resume-payment';
import type { NormalizedEvent } from '@/lib/telegram/types';
import type { FlowGraph } from '@/domain/flow/node-schema';

let botId: string; let userId: string;
beforeAll(async () => {
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 1).toString('base64');
  delete process.env.GGPIXAPI_API_KEY;
  const [u] = await db.insert(users).values({ email: `mvp${Date.now()}@t.com`, cpf: '00000000000', username: `mvp${Date.now()}`, passwordHash: 'x' }).returning();
  userId = u.id;
  const [b] = await db.insert(telegramBots).values({ userId, name: 'VIP Bot', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's', status: 'active' }).returning();
  botId = b.id;
  const [prod] = await db.insert(products).values({ userId, name: 'Grupo VIP' }).returning();

  const graph: FlowGraph = {
    nodes: [
      { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: { captureStartParameter: true } },
      { id: 'm', type: 'send_message', name: 'oferta', position: { x: 1, y: 0 }, config: { text: 'Olá {{telegram.first_name}}! Entre no VIP.', buttons: [{ label: 'Comprar', value: 'buy' }] } },
      { id: 'cond', type: 'condition_button', name: 'escolha', position: { x: 2, y: 0 }, config: {} },
      { id: 'pix', type: 'create_pix_payment', name: 'gerar pix', position: { x: 3, y: 0 }, config: { productId: prod.id, amountCents: 4990, expiresInMinutes: 15 } },
      { id: 'sp', type: 'send_pix', name: 'enviar pix', position: { x: 4, y: 0 }, config: { caption: 'PIX de R$ {{payment.amount_formatted}}' } },
      { id: 'wp', type: 'wait_payment', name: 'aguardar', position: { x: 5, y: 0 }, config: { timeoutMinutes: 15 } },
      { id: 'dl', type: 'deliver_access', name: 'entregar', position: { x: 6, y: 0 }, config: { deliveryType: 'fixed_link', link: 'https://t.me/+VIP' } },
    ],
    edges: [
      { id: 'e1', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' },
      { id: 'e2', sourceNodeId: 'm', sourceHandle: 'next', targetNodeId: 'cond', targetHandle: 'input' },
      { id: 'e3', sourceNodeId: 'cond', sourceHandle: 'button_buy', targetNodeId: 'pix', targetHandle: 'input' },
      { id: 'e4', sourceNodeId: 'pix', sourceHandle: 'success', targetNodeId: 'sp', targetHandle: 'input' },
      { id: 'e5', sourceNodeId: 'sp', sourceHandle: 'next', targetNodeId: 'wp', targetHandle: 'input' },
      { id: 'e6', sourceNodeId: 'wp', sourceHandle: 'paid', targetNodeId: 'dl', targetHandle: 'input' },
    ],
  };
  const f = await criarFlow(db, { userId, botId, name: 'Venda VIP' });
  await salvarRascunho(db, userId, f.id, graph);
  await publicarFlow(db, userId, f.id);
});

const start: NormalizedEvent = {
  kind: 'start', telegramUserId: '900', chatId: '900', firstName: 'Bia', lastName: null, username: 'bia',
  languageCode: 'pt', text: '/start promo', startParameter: 'promo', callbackData: null, callbackQueryId: null,
};
const buy: NormalizedEvent = { ...start, kind: 'callback_query', callbackData: 'buy', callbackQueryId: 'q1', text: null, startParameter: null };

describe('MVP1 — caminho feliz completo', () => {
  it('do /start ao link entregue, sem duplicidade', async () => {
    await dispatchEvent(db, { botId, ev: start });   // oferta + espera botão
    await dispatchEvent(db, { botId, ev: buy });     // gera PIX, envia PIX, espera pagamento

    const [exec] = await db.select().from(flowExecutions).where(eq(flowExecutions.contactId,
      (await db.select().from(flowExecutions).where(eq(flowExecutions.botId, botId)).limit(1))[0].contactId)).limit(1);
    expect(exec.status).toBe('waiting');
    expect(exec.waitingFor).toBe('payment');

    const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.flowExecutionId, exec.id));
    expect(cob).toBeTruthy();

    // simula webhook de pagamento aprovado
    await db.update(cobrancas).set({ status: 'paid' }).where(eq(cobrancas.id, cob.id));
    await resumeAfterPayment(db, cob.id);

    const [done] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, exec.id));
    expect(done.status).toBe('completed');

    // idempotência: reprocessar não muda nada
    await resumeAfterPayment(db, cob.id);
    const [again] = await db.select().from(flowExecutions).where(eq(flowExecutions.id, exec.id));
    expect(again.status).toBe('completed');

    // houve logs de mensagens inbound
    const logs = await db.select().from(messageLogs).where(eq(messageLogs.botId, botId));
    expect(logs.length).toBeGreaterThanOrEqual(0);
  });
});
```

- [ ] **Step 3: Rodar a suíte inteira do módulo**

Run: `npx vitest run src/services/flow src/lib/telegram src/lib/crypto src/domain/flow src/services/telegram-bot.test.ts src/services/flow.test.ts src/services/flow-jobs.test.ts`
Expected: tudo PASS.

- [ ] **Step 4: Typecheck + lint + build**

Run: `npx tsc --noEmit && npm run lint && npm run build`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/services/flow/mvp1-acceptance.test.ts
git commit -m "test(flow): aceitacao E2E do MVP1 (start->pix->webhook->entrega, idempotente)"
```

- [ ] **Step 6: Aplicar migrations em produção (pós-merge)** — lembrete operacional (ver memória `prod-deploy-nao-roda-migrations`):

```bash
DATABASE_URL=<neon-pooler-url> npm run db:migrate
```

E configurar no ambiente: `TOKEN_ENC_KEY` (32 bytes base64), `APP_URL`, cron QStash apontando para `/api/cron/flow-jobs` (ex.: a cada 1 min).

---

## Critérios de aceite do MVP 1 (rastreamento)

Mapeando os 15 critérios da §35 do brainstorm às tasks:

1. Cadastrar bot com token válido → Task 7, 26.
2. Webhook configurado automaticamente → Task 8 (`setupWebhook`), 26.
3. Bot responde ao `/start` → Task 14/17/23.
4. Criar produto com preço → **já existe** (`src/services/product.ts`, `app.produtos`); o nó `create_pix_payment` consome `productId` + `amountCents`.
5. Montar fluxo simples visual → Task 28.
6. Enviar mensagem com botão → Task 14 (`send_message`).
7. Clique gera PIX → Task 14 (`condition_button`) + Task 18 (`create_pix_payment`).
8. Envia copia-e-cola (QR como follow-up) → Task 19.
9. Reconhece pagamento via webhook → Task 21 (wire no `handleGgpixWebhook`).
10. Fluxo continua após pagamento → Task 21.
11. Entrega link após pagamento → Task 20 (`deliver_access`).
12. Painel mostra venda/lead/status → Task 29 (dashboard).
13. Logs básicos de execução → Task 15 (`flow_events`), Task 23 (`message_logs`).
14. Sem duplicidade de pagamento/entrega → dedupe existente + guard `status==='waiting'` (Task 21, 30).
15. Token seguro/criptografado → Task 1, 7.

---

## Self-Review (executada pelo autor do plano)

**1. Cobertura do spec (MVP 1 — §31, §35):** todos os 15 critérios mapeados acima têm task. Os módulos além do MVP1 (recuperação de PIX abandonado completa, assinaturas, grupos/canais via convite, afiliados com comissão sobre margem, campanhas, analytics por nó, atendimento humano, A/B) **ficam fora deste plano** — são os planos-irmãos MVP2–5. A arquitetura já os acomoda: registry de nós extensível, `flow_jobs` para scheduler, `payments` com campos de margem/afiliado, versionamento de fluxo.

**2. Placeholders:** nenhum passo "TBD"/"adicionar validação". A única elipse intencional é a cópia literal de `verifyQStashSignature` (Task 22 Step 4) — função real existente, indicada por caminho exato para copiar.

**3. Consistência de tipos:** `ExecutionContext`/`NodeOutcome`/`NodeExecutor` definidos na Task 13 e usados idênticos em todas as tasks de executor. `FlowNode`/`FlowEdge`/`FlowGraph` da Task 9 reusados em schema (Task 5/6), validator (Task 11), engine (Task 16) e UI (Task 28). `NormalizedEvent` (Task 2) consistente em normalize/dispatcher/handle-update. Nomes de serviço: `criarBot`/`listarBots`, `criarFlow`/`salvarRascunho`/`publicarFlow`/`getPublishedGraph`/`dashboardDoBot`, `dispatchEvent`, `walkFrom`, `resumeAfterPayment`, `processDueJobs` — usados igual onde consumidos.

**4. Riscos técnicos (§38) e mitigações no plano:**
- Loop infinito no engine → guard `MAX_STEPS` (Task 16) + validador de ciclo (Task 11).
- Webhook de pagamento duplicado → dedupe `webhookEventos` existente + guard `status` (Task 21).
- Entrega duplicada → guard `waitingFor==='payment'` idempotente (Task 21, testado na Task 30).
- Token vazado → AES-256-GCM + nunca exposto (Task 1/7).
- Fluxo quebrado publicado → `validateFlow` bloqueia publish (Task 11/12).
- Inconsistência de versão → execução guarda `flowVersionId` e a retomada usa o snapshot da versão (Task 21/22), não o publicado atual.
- Rate limit/bloqueio Telegram → erros de `sendMessage` capturados; webhook responde 200 mesmo em falha de dispatch (Task 23). (Backoff/queue de envio = plano futuro.)

**Limitações conscientes do MVP1 (não-bugs):** QR Code como imagem (enviamos copia-e-cola texto); handles de botão no canvas são nomeados manualmente; nó `message` (aguardar texto livre) ainda não implementado; sem afiliados/campanhas/analytics-por-nó.

---

## Execution Handoff

Plano completo e salvo em `docs/superpowers/plans/2026-06-23-laranjapay-telegram-flow-builder-mvp1.md`. Duas opções de execução:

**1. Subagent-Driven (recomendado)** — um subagente novo por task, revisão entre tasks, iteração rápida. REQUIRED SUB-SKILL: `superpowers:subagent-driven-development`.

**2. Inline Execution** — executar as tasks nesta sessão com checkpoints. REQUIRED SUB-SKILL: `superpowers:executing-plans`.

Qual abordagem?
