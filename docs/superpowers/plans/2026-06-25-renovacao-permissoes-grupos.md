# Renovação Automática + Testar Permissões + Lista de Grupos do Bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (1) Renovação automática de assinatura — botão "Renovar agora" no lembrete pré-expiração, gera PIX com desconto se configurado, entrega usa template de renovação se habilitado; (2) botão "Testar permissões do bot" no seletor de entrega de grupo/canal; (3) lista de grupos/canais que o bot já foi adicionado (rastreado via evento `my_chat_member` do Telegram), com botão "Atualizar" que reconsulta status dos grupos já conhecidos.

**Architecture:** Reaproveita `criarCarrinho`/`gerarPix`/`sendPaymentGenerated`/`applyDiscount`/`criarOuRenovar`/`fulfillPaidSale` já existentes — a venda de renovação é só mais um `source` (`'renewal'`, já no enum) passando pelo mesmo funil de PIX→webhook→entrega. Lista de grupos é uma tabela nova (`telegram_bot_chats`) alimentada pelo webhook do Telegram quando o bot é adicionado/promovido/removido de um chat (`my_chat_member`) — sem isso não há como saber, a Bot API não tem endpoint de listagem. "Testar permissões" e "Atualizar" usam o mesmo método novo `TelegramClient.getChatMember`.

**Tech Stack:** TanStack Start, Drizzle ORM, Zod, Vitest, Telegram Bot API (`getChatMember`, update type `my_chat_member`).

## Global Constraints

- Venda de renovação usa `source: 'renewal'` (já existe no enum `saleSource` e em `SaleItem.type` — sem migration de tipo).
- Desconto de renovação só se `cfg.subscription.renewalDiscountEnabled`; usa `applyDiscount` (já existe) com `discountType: 'percentage'`.
- Entrega de renovação usa `cfg.subscription.renewalDelivery` SE `renewalSpecificDeliveryEnabled`; senão cai no `plan.delivery` padrão — nunca quebra se `renewalDelivery` for null.
- `telegram_bot_chats` é só leitura derivada de eventos — nunca inventar/inferir um chat que o bot não recebeu update de verdade.
- "Atualizar" (`atualizarChatsDoBot`) NUNCA descobre chat novo — só reconsulta status dos já conhecidos. Documentar isso na UI.
- "Testar permissões" resolve o bot do funil pelo primeiro `linkedBotIds[0]` — limitação documentada, não pedir pro usuário escolher bot na UI por ora.
- `getChatMember` falhando (bot removido do grupo, sem permissão) nunca lança erro pro caller — sempre best-effort com fallback (`{status:'left'}` ou similar), igual ao padrão de `createInviteLink`/`kickMember` já usado no projeto.
- Webhook do Telegram precisa ter `my_chat_member` em `allowed_updates` (`setWebhook`) — sem isso o Telegram nunca manda esse update.
- Teste real do repo: `testDb`/`ensureMigrated`/`truncateAll`/`createUser` — nunca `@/db/client` direto.

---

## File Structure

**Schema:**
- `src/db/schema/telegram-bot-chats.ts` (criar) — tabela `telegram_bot_chats`.
- `src/db/schema/index.ts` (modificar) — export.
- `migrations/0033_telegram_bot_chats.sql` + entrada em `migrations/meta/_journal.json` (criar).

**Telegram:**
- `src/lib/telegram/types.ts` (modificar) — `TelegramClient.getChatMember`.
- `src/lib/telegram/real.ts`/`real.test.ts` (modificar) — implementação real.
- `src/lib/telegram/mock.ts` (modificar) — implementação determinística.

**Serviços:**
- `src/services/telegram-bot-chats.service.ts` (criar) — `upsertBotChat`, `listarChatsDoBot`, `atualizarChatsDoBot`.
- `src/services/telegram-bot-chats.service.test.ts` (criar).
- `src/services/telegram/funnel-webhook.service.ts` (modificar) — branch `my_chat_member`.
- `src/services/telegram/funnel-webhook.service.test.ts` (modificar).
- `src/services/funnels/funnel-runtime.service.ts` (modificar) — callback `renew:<id>`.
- `src/services/funnels/funnel-runtime.service.test.ts` (modificar).
- `src/services/funnels/funnel-jobs.service.ts` (modificar) — botão "Renovar agora" no lembrete.
- `src/services/funnels/funnel-jobs.service.test.ts` (modificar).
- `src/services/funnels/funnel-fulfillment.service.ts` (modificar) — entrega de renovação.
- `src/services/funnels/funnel-fulfillment.service.test.ts` (modificar).

**Server functions:**
- `src/lib/api/telegram-bot.functions.ts` (modificar) — `listarChatsBotFn`, `atualizarChatsBotFn`.
- `src/lib/api/funnel.functions.ts` (modificar) — `testarPermissaoGrupoFn`.

**UI:**
- `src/components/funnels/tabs/BotsTab.tsx` (modificar) — lista de grupos + botão atualizar.
- `src/components/funnels/shared/DeliverySelector.tsx` (modificar) — botão testar permissões.

---

## Shared Type Contracts

```ts
// src/lib/telegram/types.ts (adição)
export type ChatMemberStatus = 'creator' | 'administrator' | 'member' | 'restricted' | 'left' | 'kicked';
export interface TelegramClient {
  // ...métodos existentes
  getChatMember(chatId: string, userId: string): Promise<{
    status: ChatMemberStatus;
    canInviteUsers?: boolean;
    canRestrictMembers?: boolean;
  }>;
}
```

```ts
// src/db/schema/telegram-bot-chats.ts
export type TelegramBotChat = typeof telegramBotChats.$inferSelect;
// colunas: id, botId, chatId, chatTitle, chatType ('group'|'supergroup'|'channel'),
// status ('member'|'administrator'|'left'|'kicked'), canInviteUsers, canRestrictMembers,
// lastSeenAt, createdAt
```

---

### Task 1: Schema `telegram_bot_chats` + migration

**Files:**
- Create: `src/db/schema/telegram-bot-chats.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/0033_telegram_bot_chats.sql` + journal entry

**Interfaces:**
- Produces: `telegramBotChats` table, `TelegramBotChat` type.

- [ ] **Step 1: Criar o schema**

```ts
// src/db/schema/telegram-bot-chats.ts
import { pgTable, uuid, text, boolean, timestamp, uniqueIndex, pgEnum } from 'drizzle-orm/pg-core';
import { telegramBots } from './telegram-bots';

export const botChatType = pgEnum('telegram_bot_chat_type', ['group', 'supergroup', 'channel']);
export const botChatStatus = pgEnum('telegram_bot_chat_status', ['member', 'administrator', 'left', 'kicked']);

export const telegramBotChats = pgTable('telegram_bot_chats', {
  id: uuid('id').defaultRandom().primaryKey(),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  chatId: text('chat_id').notNull(),
  chatTitle: text('chat_title'),
  chatType: botChatType('chat_type').notNull(),
  status: botChatStatus('status').notNull(),
  canInviteUsers: boolean('can_invite_users'),
  canRestrictMembers: boolean('can_restrict_members'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniq: uniqueIndex('telegram_bot_chats_bot_chat_uq').on(t.botId, t.chatId),
}));

export type TelegramBotChat = typeof telegramBotChats.$inferSelect;
```

- [ ] **Step 2: Exportar** — adicionar `export * from './telegram-bot-chats';` em `src/db/schema/index.ts`.

- [ ] **Step 3: Migration à mão** (mesmo procedimento já usado nas migrations 0029-0032 deste projeto — `drizzle-kit generate` precisa de TTY indisponível):
  1. Próximo número: `ls migrations/*.sql | sort -V | tail -1` → último é `0032_funnel_subscriptions.sql`, então o seu é `0033_telegram_bot_chats.sql`.
  2. Ler `migrations/0032_funnel_subscriptions.sql` como modelo de estilo. Precisa: `CREATE TYPE "telegram_bot_chat_type"` e `"telegram_bot_chat_status"`, `CREATE TABLE "telegram_bot_chats"` (colunas snake_case batendo o schema exatamente), o índice único, FK (`bot_id`→`telegram_bots.id`). `--> statement-breakpoint` entre statements.
  3. **CRÍTICO:** adicionar entrada em `migrations/meta/_journal.json`: `{idx:33, version:"7", when:1782900300000, tag:"0033_telegram_bot_chats", breakpoints:true}`. Validar JSON.

- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit` → limpo. Run: `npx vitest run src/services/funnels/funnel.service.test.ts` (qualquer teste com `ensureMigrated()` aplica a migration nova — confirma que o SQL é válido).

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/telegram-bot-chats.ts src/db/schema/index.ts migrations/
git commit -m "feat(bots): schema telegram_bot_chats + migration"
```

---

### Task 2: `TelegramClient.getChatMember`

**Files:**
- Modify: `src/lib/telegram/types.ts`
- Modify: `src/lib/telegram/real.ts`
- Modify: `src/lib/telegram/real.test.ts`
- Modify: `src/lib/telegram/mock.ts`

**Interfaces:**
- Produces: `TelegramClient.getChatMember(chatId, userId): Promise<{status, canInviteUsers?, canRestrictMembers?}>`.

- [ ] **Step 1: Adicionar à interface**

Em `src/lib/telegram/types.ts`:

```ts
export type ChatMemberStatus = "creator" | "administrator" | "member" | "restricted" | "left" | "kicked";
```

E na `TelegramClient`:

```ts
  getChatMember(chatId: string, userId: string): Promise<{
    status: ChatMemberStatus;
    canInviteUsers?: boolean;
    canRestrictMembers?: boolean;
  }>;
```

- [ ] **Step 2: Escrever o teste (falha)**

```ts
// adicionar em src/lib/telegram/real.test.ts
it("getChatMember chama getChatMember da Bot API e mapeia o status", async () => {
  stubFetch({ status: "administrator", can_invite_users: true, can_restrict_members: true });
  const tg = createRealTelegram("TOK");
  const r = await tg.getChatMember("-100123", "999");
  expect(r).toEqual({ status: "administrator", canInviteUsers: true, canRestrictMembers: true });
});
```

- [ ] **Step 3: Rodar e ver falhar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → FAIL.

- [ ] **Step 4: Implementar em `real.ts`**

```ts
    async getChatMember(chatId, userId) {
      const r = await call<{ status: string; can_invite_users?: boolean; can_restrict_members?: boolean }>(
        "getChatMember",
        { chat_id: chatId, user_id: userId },
      );
      return {
        status: r.status as import("./types").ChatMemberStatus,
        canInviteUsers: r.can_invite_users,
        canRestrictMembers: r.can_restrict_members,
      };
    },
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → PASS.

- [ ] **Step 6: Implementar em `mock.ts`**

Adicionar ao objeto retornado por `createMockTelegram` (ler o arquivo atual primeiro — já tem `inviteLinksCreated`/`kicked`/`chatActions`/etc de tasks anteriores, NÃO remover nada):

```ts
    async getChatMember(_chatId, _userId) {
      return { status: "administrator", canInviteUsers: true, canRestrictMembers: true };
    },
```

- [ ] **Step 7: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/lib/telegram/types.ts src/lib/telegram/real.ts src/lib/telegram/real.test.ts src/lib/telegram/mock.ts
git commit -m "feat(telegram): getChatMember (status + permissoes de admin)"
```

---

### Task 3: Serviço `telegram-bot-chats.service.ts`

**Files:**
- Create: `src/services/telegram-bot-chats.service.ts`
- Test: `src/services/telegram-bot-chats.service.test.ts`

**Interfaces:**
- Consumes: `telegramBotChats` (Task 1), `tg.getChatMember` (Task 2).
- Produces:
  - `upsertBotChat(db, botId, raw: { chat: {id, title?, type}, new_chat_member: {status, can_invite_users?, can_restrict_members?} }): Promise<void>` — extrai do payload bruto do Telegram `my_chat_member`, insere ou atualiza por `(botId, chatId)`.
  - `listarChatsDoBot(db, userId, botId): Promise<TelegramBotChat[]>` — valida ownership do bot.
  - `atualizarChatsDoBot(db, tg, userId, botId): Promise<void>` — para cada chat conhecido, chama `tg.getChatMember` e atualiza status/permissões/lastSeenAt.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// src/services/telegram-bot-chats.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, telegramBotChats } from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import { upsertBotChat, listarChatsDoBot, atualizarChatsDoBot } from "./telegram-bot-chats.service";

let userId: string;
let botId: string;
beforeAll(async () => {
  await ensureMigrated();
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  const [b] = await testDb
    .insert(telegramBots)
    .values({ userId, name: "B", tokenEncrypted: "x", tokenMask: "****0", webhookSecret: "s" })
    .returning();
  botId = b.id;
});

describe("telegram-bot-chats.service", () => {
  it("upsertBotChat insere um chat novo e atualiza na segunda chamada (mesmo par botId+chatId)", async () => {
    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "administrator", can_invite_users: true, can_restrict_members: true },
    });
    let rows = await testDb.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe("administrator");

    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "left" },
    });
    rows = await testDb.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
    expect(rows.length).toBe(1); // upsert, não duplica
    expect(rows[0].status).toBe("left");
  });

  it("listarChatsDoBot retorna os chats do bot, valida ownership", async () => {
    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "administrator" },
    });
    const lista = await listarChatsDoBot(testDb, userId, botId);
    expect(lista.length).toBe(1);
    const { user: other } = await createUser();
    await expect(listarChatsDoBot(testDb, other.id, botId)).rejects.toThrow();
  });

  it("atualizarChatsDoBot reconsulta status via getChatMember pros chats conhecidos", async () => {
    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "member" },
    });
    const tg = createMockTelegram();
    await atualizarChatsDoBot(testDb, tg, userId, botId);
    const lista = await listarChatsDoBot(testDb, userId, botId);
    expect(lista[0].status).toBe("administrator"); // mock.getChatMember sempre retorna 'administrator'
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/telegram-bot-chats.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

```ts
// src/services/telegram-bot-chats.service.ts
import { eq, and } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { TelegramClient } from "@/lib/telegram/types";
import { telegramBotChats, telegramBots, type TelegramBotChat } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";

interface RawMyChatMember {
  chat: { id: number; title?: string; type: string };
  new_chat_member: { status: string; can_invite_users?: boolean; can_restrict_members?: boolean };
}

const VALID_CHAT_TYPES = ["group", "supergroup", "channel"] as const;
const VALID_STATUSES = ["member", "administrator", "left", "kicked"] as const;

function mapChatType(t: string): TelegramBotChat["chatType"] {
  return (VALID_CHAT_TYPES as readonly string[]).includes(t) ? (t as TelegramBotChat["chatType"]) : "group";
}
function mapStatus(s: string): TelegramBotChat["status"] {
  if ((VALID_STATUSES as readonly string[]).includes(s)) return s as TelegramBotChat["status"];
  return s === "creator" ? "administrator" : s === "restricted" ? "member" : "left";
}

export async function upsertBotChat(db: DB, botId: string, raw: RawMyChatMember): Promise<void> {
  const chatId = String(raw.chat.id);
  const status = mapStatus(raw.new_chat_member.status);
  const existing = await db
    .select({ id: telegramBotChats.id })
    .from(telegramBotChats)
    .where(and(eq(telegramBotChats.botId, botId), eq(telegramBotChats.chatId, chatId)));
  const values = {
    chatTitle: raw.chat.title ?? null,
    chatType: mapChatType(raw.chat.type),
    status,
    canInviteUsers: raw.new_chat_member.can_invite_users ?? null,
    canRestrictMembers: raw.new_chat_member.can_restrict_members ?? null,
    lastSeenAt: new Date(),
  };
  if (existing.length > 0) {
    await db.update(telegramBotChats).set(values).where(eq(telegramBotChats.id, existing[0].id));
  } else {
    await db.insert(telegramBotChats).values({ botId, chatId, ...values });
  }
}

async function requireBotOwned(db: DB, userId: string, botId: string) {
  const [b] = await db
    .select()
    .from(telegramBots)
    .where(and(eq(telegramBots.id, botId), eq(telegramBots.userId, userId)));
  if (!b) throw new NotFoundError("bot não encontrado");
  return b;
}

export async function listarChatsDoBot(db: DB, userId: string, botId: string): Promise<TelegramBotChat[]> {
  await requireBotOwned(db, userId, botId);
  return db.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
}

export async function atualizarChatsDoBot(
  db: DB,
  tg: TelegramClient,
  userId: string,
  botId: string,
): Promise<void> {
  const bot = await requireBotOwned(db, userId, botId);
  const chats = await db.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
  for (const chat of chats) {
    try {
      const r = await tg.getChatMember(chat.chatId, bot.telegramBotId ?? "");
      await db
        .update(telegramBotChats)
        .set({
          status: mapStatus(r.status),
          canInviteUsers: r.canInviteUsers ?? null,
          canRestrictMembers: r.canRestrictMembers ?? null,
          lastSeenAt: new Date(),
        })
        .where(eq(telegramBotChats.id, chat.id));
    } catch (e) {
      console.error(`[telegram-bot-chats] getChatMember falhou para chat ${chat.chatId}`, e);
    }
  }
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/telegram-bot-chats.service.test.ts` → PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/services/telegram-bot-chats.service.ts src/services/telegram-bot-chats.service.test.ts
git commit -m "feat(bots): servico de chats do bot (upsert via my_chat_member, listar, atualizar status)"
```

---

### Task 4: Webhook captura `my_chat_member`

**Files:**
- Modify: `src/lib/telegram/real.ts` (allowed_updates)
- Modify: `src/services/telegram/funnel-webhook.service.ts`
- Modify: `src/services/telegram/funnel-webhook.service.test.ts`

**Interfaces:**
- Consumes: `upsertBotChat` (Task 3).
- Produces: comportamento — update `my_chat_member` é capturado e salvo, sem passar por `handleFunnelEvent`.

- [ ] **Step 1: Adicionar `my_chat_member` ao `allowed_updates`**

Em `src/lib/telegram/real.ts`, no método `setWebhook`, trocar `allowed_updates: ["message", "callback_query"]` por `allowed_updates: ["message", "callback_query", "my_chat_member"]`.

- [ ] **Step 2: Escrever o teste (falha)**

```ts
// adicionar em src/services/telegram/funnel-webhook.service.test.ts (usar fixtures já existentes: testDb, ensureMigrated, truncateAll, createUser, telegramBots)
it("update my_chat_member salva o chat sem disparar handleFunnelEvent", async () => {
  const [bot] = await testDb
    .insert(telegramBots)
    .values({ userId, name: "B", tokenEncrypted: "x", tokenMask: "****0", webhookSecret: "s123", status: "active" })
    .returning();
  const body = JSON.stringify({
    my_chat_member: {
      chat: { id: -100999, title: "Canal X", type: "channel" },
      new_chat_member: { status: "administrator", can_invite_users: true },
    },
  });
  const r = await handleFunnelWebhook(testDb, {
    botId: bot.id,
    secret: "s123",
    secretHeader: null,
    rawBody: body,
  });
  expect(r.status).toBe(200);
  const chats = await testDb.select().from(telegramBotChats).where(eq(telegramBotChats.botId, bot.id));
  expect(chats.length).toBe(1);
  expect(chats[0].chatTitle).toBe("Canal X");
});
```

> **Nota ao implementador:** confirme os imports já presentes no topo do arquivo de teste (`telegramBotChats` de `@/db/schema`, `eq` de `drizzle-orm`) e adicione os que faltarem.

- [ ] **Step 3: Rodar e ver falhar.** Run: `npx vitest run src/services/telegram/funnel-webhook.service.test.ts` → FAIL.

- [ ] **Step 4: Implementar o branch**

Em `src/services/telegram/funnel-webhook.service.ts`, adicionar o import `import { upsertBotChat } from "@/services/telegram-bot-chats.service";` e, logo após o `try { raw = JSON.parse(...) }` e ANTES da linha `const ev = normalizeUpdate(raw);`:

```ts
  if ((raw as { my_chat_member?: unknown }).my_chat_member) {
    try {
      await upsertBotChat(
        db,
        bot.id,
        (raw as { my_chat_member: Parameters<typeof upsertBotChat>[2] }).my_chat_member,
      );
    } catch (e) {
      console.error("[funnel-webhook] upsertBotChat falhou", e);
    }
    return { status: 200 };
  }
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/services/telegram/funnel-webhook.service.test.ts` → PASS.

- [ ] **Step 6: Rodar a suíte completa + commit**

Run: `npx vitest run src/services/telegram src/lib/telegram` → tudo verde, sem regressão.

```bash
git add src/lib/telegram/real.ts src/services/telegram/funnel-webhook.service.ts src/services/telegram/funnel-webhook.service.test.ts
git commit -m "feat(bots): webhook captura my_chat_member e salva em telegram_bot_chats"
```

---

### Task 5: Server functions — lista de chats + testar permissões

**Files:**
- Modify: `src/lib/api/telegram-bot.functions.ts`
- Modify: `src/lib/api/funnel.functions.ts`

**Interfaces:**
- Consumes: `listarChatsDoBot`/`atualizarChatsDoBot` (Task 3), `tg.getChatMember` (Task 2).
- Produces: `listarChatsBotFn({botId})`, `atualizarChatsBotFn({botId})`, `testarPermissaoGrupoFn({funnelId, chatId})`.

- [ ] **Step 1: Adicionar em `telegram-bot.functions.ts`** (ler o arquivo primeiro pra seguir o padrão exato de import/cast já usado nas outras funções desse arquivo):

```ts
export const listarChatsBotFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { listarChatsDoBot } = await import("@/services/telegram-bot-chats.service");
    return listarChatsDoBot(getDb(), context.userId, data.botId) as unknown as Promise<
      Record<string, unknown>[]
    >;
  });

export const atualizarChatsBotFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { atualizarChatsDoBot } = await import("@/services/telegram-bot-chats.service");
    const { getBotDecryptedToken } = await import("@/services/telegram-bot");
    const { telegramFor } = await import("@/lib/telegram/client");
    const db = getDb();
    const { token } = await getBotDecryptedToken(db, data.botId);
    await atualizarChatsDoBot(db, telegramFor(token), context.userId, data.botId);
    return { ok: true as const };
  });
```

- [ ] **Step 2: Adicionar em `funnel.functions.ts`** (ler o arquivo primeiro pra confirmar o padrão de cast e o nome exato do serviço de funil):

```ts
export const testarPermissaoGrupoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), chatId: z.string().min(1) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { obterFunnel } = await import("@/services/funnels/funnel.service");
    const { getBotDecryptedToken } = await import("@/services/telegram-bot");
    const { telegramFor } = await import("@/lib/telegram/client");
    const { DomainError } = await import("@/lib/errors");
    const db = getDb();
    const funnel = await obterFunnel(db, context.userId, data.funnelId);
    const botId = funnel.configJson.bots.linkedBotIds[0];
    if (!botId) throw new DomainError("nenhum bot vinculado a este funil", "NO_BOT_LINKED");
    const { bot, token } = await getBotDecryptedToken(db, botId);
    const tg = telegramFor(token);
    try {
      const r = await tg.getChatMember(data.chatId, bot.telegramBotId ?? "");
      return {
        isAdmin: r.status === "administrator" || r.status === "creator",
        canInviteUsers: r.canInviteUsers ?? false,
        canRestrictMembers: r.canRestrictMembers ?? false,
      };
    } catch {
      return { isAdmin: false, canInviteUsers: false, canRestrictMembers: false };
    }
  });
```

- [ ] **Step 3: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo. Ajustar imports/casts conforme o padrão real encontrado nos dois arquivos (eles já têm funções similares — seguir o mesmo estilo de `SerializableFunnel`/imports dinâmicos).

```bash
git add src/lib/api/telegram-bot.functions.ts src/lib/api/funnel.functions.ts
git commit -m "feat(bots): server fns - listar/atualizar chats do bot, testar permissao de grupo"
```

---

### Task 6: UI — lista de grupos no `BotsTab`

**Files:**
- Modify: `src/components/funnels/tabs/BotsTab.tsx`

**Interfaces:**
- Consumes: `listarChatsBotFn`/`atualizarChatsBotFn` (Task 5).

- [ ] **Step 1: Ler o arquivo atual por completo** (já tem lista de bots vinculados/desvincular — Task da fundação). Adicionar, dentro do `<li>` de cada bot vinculado (ou como uma seção expansível), um bloco que usa `useQuery({queryKey:['bot-chats', b.id], queryFn: () => listarChatsBotFn({data:{botId: b.id}})})` pra listar os chats conhecidos: título, tipo, badge de status (verde se `administrator`, cinza senão), e um botão "Atualizar" (`useMutation` chamando `atualizarChatsBotFn`, invalidando a query ao terminar). Adicionar um texto pequeno explicando a limitação: *"Mostra grupos/canais que o bot já foi adicionado. Não descobre grupo novo — adicione o bot lá primeiro."*

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/components/funnels/tabs/BotsTab.tsx
git commit -m "feat(bots): lista de grupos/canais conhecidos + botao atualizar na aba Bots"
```

---

### Task 7: UI — botão "Testar permissões" no `DeliverySelector`

**Files:**
- Modify: `src/components/funnels/shared/DeliverySelector.tsx`

**Interfaces:**
- Consumes: `testarPermissaoGrupoFn` (Task 5). Precisa receber `funnelId` como prop nova — checar todos os consumidores de `DeliverySelector` (vários: `PlansTab`/`PlanEditorList`, `OrderBumpTab`, `PacksTab`, `OfferSequenceEditor`, `SubscriptionTab`) e propagar a prop `funnelId` por todos eles.

- [ ] **Step 1: Adicionar prop `funnelId` opcional ao `DeliverySelector`**

```tsx
export function DeliverySelector({
  value,
  onChange,
  funnelId,
}: {
  value: DeliveryConfig;
  onChange: (d: DeliveryConfig) => void;
  funnelId?: string;
}) {
```

Se `funnelId` não for passado, o botão "Testar permissões" simplesmente não aparece (evita ter que propagar a prop em TODO lugar imediatamente — pode ser feito progressivamente; pelo menos `PlanEditorList`/`PlansTab`, que já têm acesso a `config`/rota, devem propagar).

- [ ] **Step 2: Adicionar o botão** (dentro do bloco condicional de grupo/canal, ao lado do aviso de permissão já existente da Task 11 do plano anterior):

```tsx
import { useMutation } from "@tanstack/react-query";
import { testarPermissaoGrupoFn } from "@/lib/api/funnel.functions";
import { Button } from "@/components/ui/button";
// ...dentro do componente:
  const testar = useMutation({
    mutationFn: () => testarPermissaoGrupoFn({ data: { funnelId: funnelId!, chatId: value.chatId ?? "" } }),
  });
// ...no JSX, dentro do bloco telegram_group/telegram_channel, após o chip de aviso:
      {funnelId && value.chatId && (
        <div className="space-y-1.5">
          <Button variant="outline" size="sm" onClick={() => testar.mutate()} disabled={testar.isPending}>
            Testar permissões
          </Button>
          {testar.data && (
            <p className={testar.data.isAdmin ? "text-xs text-success" : "text-xs text-destructive"}>
              {testar.data.isAdmin
                ? "✅ Bot é admin — pode convidar e remover membros."
                : "⚠️ Bot não é admin deste grupo/canal — adicione como admin com permissão de convidar e remover."}
            </p>
          )}
        </div>
      )}
```

- [ ] **Step 3: Propagar `funnelId` no(s) consumidor(es) mais diretos**

Em `src/components/funnels/shared/PlanEditorList.tsx`, adicionar `funnelId?: string` à prop da lista e passar pro `<DeliverySelector funnelId={funnelId} .../>` interno. Em `PlansTab.tsx` e `UpsellTab.tsx`, passar `funnelId={config bots... }` — como `FunnelConfig` não carrega o próprio `id`, e os Tabs hoje só recebem `{config, onChange}` (sem `funnelId`), trocar a assinatura dos Tabs pra também receber `funnelId` é uma mudança maior — para ESTA task, limitar o escopo: adicionar a prop em `DeliverySelector`/`PlanEditorList` (preparando o terreno) mas só conectar de fato em `PlansTab` se o `funnelId` já estiver disponível ali sem mudar a assinatura de mais arquivos. Se não estiver disponível sem tocar em mais arquivos, deixar a prop pronta e não conectada (botão não aparece ainda) — está OK, documentar como follow-up no commit. Não é bloqueante: o objetivo desta task é o método/server fn funcionarem e o componente saber renderizar quando tiver `funnelId`; conectar 100% dos pontos de uso é trabalho incremental.

- [ ] **Step 4: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/components/funnels/shared/DeliverySelector.tsx src/components/funnels/shared/PlanEditorList.tsx
git commit -m "feat(funnel): botao testar permissoes do bot no seletor de entrega de grupo/canal"
```

---

### Task 8: Runtime — callback `renew:<subscriptionId>`

**Files:**
- Modify: `src/services/funnels/funnel-runtime.service.ts`
- Modify: `src/services/funnels/funnel-runtime.service.test.ts`

**Interfaces:**
- Consumes: `applyDiscount` (`@/domain/funnel/cart`), `criarCarrinho`/`gerarPix` (`./funnel-sales.service`), `findPlanById`.
- Produces: comportamento — `renew:<subscriptionId>` gera uma venda `source:'renewal'` com desconto (se habilitado) e envia o PIX.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// adicionar em src/services/funnels/funnel-runtime.service.test.ts (usar fixtures já existentes; importar funnelSubscriptions de @/db/schema se ainda não importado)
it("renew:<id> gera venda de renovacao com desconto quando habilitado", async () => {
  const cfg = defaultFunnelConfig();
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [{ id: planId, name: "VIP", priceCents: 10000, duration: "monthly", buttonColor: "default", deliveryMode: "default", delivery: null, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: "random" } }];
  cfg.subscription.renewalDiscountEnabled = true;
  cfg.subscription.renewalDiscountPercentage = 10;
  await atualizarConfig(testDb, userId, funnelId, cfg);
  await atualizarStatus(testDb, userId, funnelId, "active");

  const [sub] = await testDb
    .insert(funnelSubscriptions)
    .values({ userId, funnelId, contactId, planId, currentPeriodEnd: new Date(Date.now() + 86400000) })
    .returning();

  await handleFunnelEvent(testDb, { botId, ev: cb(`renew:${sub.id}`) });

  const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
  const renewalSale = sales.find((s) => s.source === "renewal");
  expect(renewalSale?.status).toBe("pix_created");
  expect(renewalSale?.totalCents).toBe(9000); // 10000 - 10%
});
```

> **Nota ao implementador:** confirme os nomes exatos de `contactId`/`cb`/`planId`/`funnelId`/`userId`/`botId` já existentes no `beforeEach` do arquivo (são os mesmos usados pelos testes de upsell/downsell já presentes); ajuste o teste se o contato precisar ser criado explicitamente no `beforeEach` em vez de via `start`.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-runtime.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

Em `src/services/funnels/funnel-runtime.service.ts`, adicionar o import `import { funnelSubscriptions } from "@/db/schema";` (se ainda não importado — provavelmente só `funnelSales` está) e, dentro do bloco `if (ev.kind === "callback_query") { ... }`, adicionar um novo `if (data.startsWith("renew:"))`:

```ts
    if (data.startsWith("renew:")) {
      const subscriptionId = data.slice("renew:".length);
      const [sub] = await db
        .select()
        .from(funnelSubscriptions)
        .where(eq(funnelSubscriptions.id, subscriptionId));
      if (!sub) return;
      const plan = findPlanById(cfg, sub.planId);
      if (!plan) return;
      const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
      const { pix } = await import("@/lib/payments/instance");
      const discountCents = cfg.subscription.renewalDiscountEnabled
        ? applyDiscount(plan.priceCents, { discountType: "percentage", discountValue: cfg.subscription.renewalDiscountPercentage })
        : 0;
      const sale = await criarCarrinho(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        source: "renewal",
        planId: plan.id,
        items: [{ id: plan.id, type: "renewal", name: plan.name, priceCents: plan.priceCents, quantity: 1 }],
        discountCents,
      });
      const withPix = await gerarPix(db, pix, sale.id);
      await sendPaymentGenerated(tg, ev.chatId, withPix, plan.name, cfg.payment.generated);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        saleId: sale.id,
        type: "subscription.renewal_offered",
      });
      return;
    }
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-runtime.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/services/funnels` → tudo verde, sem regressão.

```bash
git add src/services/funnels/funnel-runtime.service.ts src/services/funnels/funnel-runtime.service.test.ts
git commit -m "feat(funnel): callback renew gera PIX de renovacao com desconto configurado"
```

---

### Task 9: Botão "Renovar agora" no lembrete de expiração

**Files:**
- Modify: `src/services/funnels/funnel-jobs.service.ts`
- Modify: `src/services/funnels/funnel-jobs.service.test.ts`

**Interfaces:**
- Consumes: callback `renew:<id>` (Task 8, só precisa do botão apontar pro valor certo).

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// adicionar em src/services/funnels/funnel-jobs.service.test.ts
it("lembrete de assinatura inclui botao Renovar agora com desconto no texto quando habilitado", async () => {
  const cfg = defaultFunnelConfig();
  cfg.subscription.reminderMessage = "Sua assinatura vence em {dias} dias.";
  cfg.subscription.renewalDiscountEnabled = true;
  cfg.subscription.renewalDiscountPercentage = 15;
  await atualizarConfig(testDb, userId, funnelId, cfg);

  const [sub] = await testDb
    .insert(funnelSubscriptions)
    .values({ userId, funnelId, contactId, planId: "p1", currentPeriodEnd: new Date(Date.now() + 86400000) })
    .returning();

  await scheduleJob(testDb, {
    userId, funnelId, botId, contactId,
    kind: "subscription_reminder",
    scheduledAt: new Date(Date.now() - 1000),
    payload: { subscriptionId: sub.id, day: 1 },
  });
  await processDueJobs(testDb);

  const lastMsg = sharedMock.sent[sharedMock.sent.length - 1];
  expect(lastMsg.buttons?.some((b) => b.value === `renew:${sub.id}`)).toBe(true);
  expect(lastMsg.buttons?.find((b) => b.value === `renew:${sub.id}`)?.label).toContain("15%");
});
```

> **Nota ao implementador:** confirme o nome real do mock telegram compartilhado usado neste arquivo de teste (provavelmente `sharedMock` via `vi.mock`, igual ao padrão de outros testes deste arquivo) antes de usar.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

Em `sendSubscriptionReminder` (`funnel-jobs.service.ts`), trocar a linha `await tg.sendMessage({ chatId: contact.chatId, text: renderVars(sub.reminderMessage, vars) });` por:

```ts
  const renewLabel = sub.renewalDiscountEnabled
    ? `Renovar agora (-${sub.renewalDiscountPercentage}%)`
    : "Renovar agora";
  await tg.sendMessage({
    chatId: contact.chatId,
    text: renderVars(sub.reminderMessage, vars),
    buttons: [{ label: renewLabel, value: `renew:${subscriptionId}` }],
  });
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/services/funnels` → tudo verde.

```bash
git add src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-jobs.service.test.ts
git commit -m "feat(funnel): botao Renovar agora no lembrete de expiracao de assinatura"
```

---

### Task 10: Entrega de renovação usa `renewalDelivery` quando habilitado

**Files:**
- Modify: `src/services/funnels/funnel-fulfillment.service.ts`
- Modify: `src/services/funnels/funnel-fulfillment.service.test.ts`

**Interfaces:**
- Consumes: `cfg.subscription.renewalDelivery`/`.renewalSpecificDeliveryEnabled`.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// adicionar em src/services/funnels/funnel-fulfillment.service.test.ts (seguir o padrao de fixtures/mock ja usado neste arquivo)
it("venda de renovacao usa renewalDelivery quando renewalSpecificDeliveryEnabled", async () => {
  const cfg = defaultFunnelConfig();
  cfg.plans = [{ id: "p1", name: "VIP", priceCents: 4990, duration: "monthly", buttonColor: "default", deliveryMode: "custom", delivery: { type: "message", message: "entrega padrao" }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: "random" } }];
  cfg.subscription.renewalSpecificDeliveryEnabled = true;
  cfg.subscription.renewalDelivery = { type: "message", message: "entrega de renovacao" };
  await atualizarConfig(testDb, userId, funnelId, cfg);

  const [cob] = await testDb.insert(cobrancas).values({ userId, valorBaseCents: 4990, taxaCents: 0, liquidoCents: 4990, status: "paid", expiresAt: new Date(Date.now() + 60000) }).returning();
  await testDb.insert(funnelSales).values({ userId, funnelId, botId, contactId, source: "renewal", planId: "p1", status: "pix_created", providerChargeId: cob.id, itemsJson: [], subtotalCents: 4990, totalCents: 4990 });

  await fulfillPaidSale(testDb, cob.id);

  expect(sharedMock.sent.some((m) => m.text.includes("entrega de renovacao"))).toBe(true);
  expect(sharedMock.sent.some((m) => m.text.includes("entrega padrao"))).toBe(false);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-fulfillment.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

Em `funnel-fulfillment.service.ts`, na função `deliver`, trocar o bloco:

```ts
  // entrega do produto: pack avulso OU plano principal
  const plan = funnel.configJson.plans.find((p) => p.id === updated.planId);
  if (updated.source === "pack" && updated.packId) {
    const pack = funnel.configJson.packs.items.find((p) => p.id === updated.packId);
    if (pack) await entregar(tg, contact.chatId, pack.delivery, vars);
  } else {
    const delivery = plan?.delivery ?? null;
    if (delivery) await entregar(tg, contact.chatId, delivery, vars);
  }
```

por:

```ts
  // entrega do produto: pack avulso, renovacao (entrega especifica se habilitada) OU plano principal
  const plan = funnel.configJson.plans.find((p) => p.id === updated.planId);
  if (updated.source === "pack" && updated.packId) {
    const pack = funnel.configJson.packs.items.find((p) => p.id === updated.packId);
    if (pack) await entregar(tg, contact.chatId, pack.delivery, vars);
  } else if (
    updated.source === "renewal" &&
    funnel.configJson.subscription.renewalSpecificDeliveryEnabled &&
    funnel.configJson.subscription.renewalDelivery
  ) {
    await entregar(tg, contact.chatId, funnel.configJson.subscription.renewalDelivery, vars);
  } else {
    const delivery = plan?.delivery ?? null;
    if (delivery) await entregar(tg, contact.chatId, delivery, vars);
  }
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-fulfillment.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/services/funnels` → tudo verde.

```bash
git add src/services/funnels/funnel-fulfillment.service.ts src/services/funnels/funnel-fulfillment.service.test.ts
git commit -m "feat(funnel): entrega de renovacao usa renewalDelivery quando habilitado"
```

---

### Task 11: Verificação final + deploy

**Files:** nenhum novo — só verificação.

- [ ] **Step 1: Suite completa do módulo**

Run: `npx vitest run src/services/funnels src/domain/funnel src/lib/telegram src/services/telegram-bot-chats.service.test.ts`
Expected: tudo passa, sem regressão.

- [ ] **Step 2: Typecheck + lint**

Run: `npx tsc --noEmit` → limpo.
Run: `npx eslint --fix` nos arquivos tocados (Tasks 1-10) → re-rodar Step 1 e Step 2.

- [ ] **Step 3: Build de produção**

Run: `npx vite build` (background, ~70s) → sem erro.

- [ ] **Step 4: Suite completa do repositório**

Run: `npx vitest run` → sem regressão (flake conhecido de `admin/metrics` sob paralelismo não é desta feature).

- [ ] **Step 5: Aplicar migration em produção + commit + deploy**

Esta feature TEM migration nova (`0033_telegram_bot_chats`). Pós-merge, aplicar com `DATABASE_URL=<neon-pooler> npm run db:migrate` antes ou logo depois do deploy (a tabela só é populada por eventos novos, não há backfill necessário).

```bash
git add -A
git commit -m "test(bots): verificacao final - renovacao automatica, testar permissoes, lista de grupos" --allow-empty
```

Deploy: `npx vercel --prod --yes`.

---

## Self-Review

**1. Cobertura:** Renovação automática (design §1) → Tasks 8-10. Testar permissões (§2) → Tasks 2, 5 (parte), 7. Lista de grupos (§3) → Tasks 1, 3, 4, 5 (parte), 6.

**2. Placeholders:** nenhum — toda task com código completo ou instrução cirúrgica de qual bloco trocar.

**3. Consistência de tipos:** `source: 'renewal'`/`SaleItem.type: 'renewal'` já existiam no schema (Task 8 só os usa, não cria). `getChatMember` (Task 2) com a mesma assinatura usada em Tasks 3, 5, 7. `upsertBotChat` (Task 3) consumido com a mesma assinatura em Task 4.

**Risco aceito e documentado:** Task 7 propaga `funnelId` até o `DeliverySelector` mas pode não conectar 100% dos pontos de uso no primeiro pass (escopo reduzido explícito) — o botão simplesmente não aparece onde `funnelId` não foi propagado ainda, sem quebrar nada (prop opcional).

---

## Execution Handoff

Plano completo, salvo em `docs/superpowers/plans/2026-06-25-renovacao-permissoes-grupos.md`. Execução por Subagent-Driven Development, deploy ao final.
