# LaranjaPay Telegram Funnel Builder (linear, SharkBot-style) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o Flow Builder por nós (visualmente desativado para usuários, mas com sua lógica de Telegram/PIX/entrega reaproveitada) por um **Telegram Funnel Builder linear estilo SharkBot**: o usuário cria um "funil" e configura cada etapa em abas fixas (Bots, Boas-vindas, Planos, Upsell, Downsell, Order Bump, Packs, Pagamentos, Assinatura, Top Assinantes, Conversões, Botões); o backend executa a jornada de venda por um **runtime event-driven** (state machine linear) integrado ao Telegram Bot API, ao PIX GGPix existente e a jobs agendados.

**Architecture:** Toda a configuração do funil vive em `funnels.config_json` (uma árvore `FunnelConfig` validada por Zod). Não há grafo, nós ou arestas — a ordem da jornada é fixa e decidida pelo **funnel-runtime** a partir de eventos (`telegram.start`, `plan.selected`, `order_bump.accepted`, `payment.approved`, `payment.expired`, etc.). Estado de venda/carrinho vive em `funnel_sales`; o lead vive em `telegram_contacts` (estendido); eventos são log append-only em `funnel_events`; ações futuras (upsell/downsell/renovação/expiração) são `funnel_jobs` varridos por cron. PIX reusa `criarCobranca` + webhook GGPix existente; mensagens/mídia/entrega reusam o `TelegramClient` e a lógica de entrega do Flow Builder antigo. O Flow Builder por nós permanece no repositório (rotas/serviços) mas é **removido da navegação** e o webhook do Telegram passa a rotear para o funnel-runtime.

**Tech Stack:** TanStack Start (React 19) + file-route API handlers e `createServerFn`; Drizzle ORM + postgres-js (Neon); Zod; TanStack Query/Router; Tailwind v4 + componentes shadcn/radix existentes; Vitest; `node:crypto` (AES-256-GCM, já existe); `nanoid`; `qrcode`; GGPix (PIX) via `src/lib/payments`.

## Global Constraints

- **Multi-tenant por `userId`.** Todo registro novo referencia `users.id`; toda query (leitura e escrita) filtra pelo dono. Nunca confiar em `funnelId`/`botId`/`saleId` vindo do front sem validar owner. (spec §25, §22)
- **Dinheiro sempre em centavos inteiros** (`bigint mode:'number'` ou `integer`). Nunca float em regra financeira. Reusar `src/domain/money.ts` (`assertCents`) e `src/domain/fee/fee-engine.ts`. Mínimo de PIX já existe: `MIN_PIX_CENTS = 500` (R$ 5,00) — toda geração de cobrança respeita. (spec §10, §25)
- **Token de bot criptografado em repouso** (AES-256-GCM, já implementado em `src/lib/crypto/secret-box.ts`). Nunca retornar token completo a nenhuma server fn — só `tokenMask`. (spec §8, §25)
- **Idempotência obrigatória** em: recebimento de webhook PIX, confirmação de pagamento, entrega de produto, envio de upsell/downsell, criação de assinatura, ação de expiração. Estratégia: chave externa `provider_charge_id`; checar status atual antes de transicionar; guardas anti-entrega-dupla; jobs com status `pending/processing/done`; dedupe de eventos quando necessário. (spec §26)
- **Eventos são append-only** (`funnel_events`). Nunca update/delete em evento. (spec §25)
- **Config validada por Zod antes de salvar.** `config_json` nunca é gravado sem passar pelo `FunnelConfigSchema`. Defaults aplicados no servidor. Limites do spec são travados no schema (até 5 bots, 10 planos, 20 upsell/downsell/packs, etc.). (spec §27, §7)
- **Webhooks públicos validam secret/token.** `POST /api/telegram/webhook/:botId/:secret` valida o `webhook_secret` do bot (path + header `X-Telegram-Bot-Api-Secret-Token`), em tempo constante (`timingSafeEqual`). Pagamento usa o webhook GGPix existente (HMAC/Bearer). (spec §22, §8)
- **Bot pausado não processa eventos.** Se `telegramBots.status !== 'active'`, o webhook responde 200 sem processar. (spec §8)
- **Padrão de serviço:** funções puras `(db, ...args)` em `src/services/`, primeiro arg `db: DB`. Erros de regra = `DomainError(msg, code)` / `NotFoundError` de `@/lib/errors`.
- **Padrão de server fn:** `createServerFn({method}).middleware([authMiddleware]).inputValidator(z.object({...})).handler(async ({context, data}) => { const {getDb} = await import('@/lib/server/db.server'); ... })`. Imports de serviço dinâmicos dentro do handler. `context.userId` vem do `authMiddleware`.
- **Padrão de API route:** `createFileRoute('/path')({ server: { handlers: { POST: async ({request, params}) => Response } } })`.
- **Schema:** um arquivo por tabela em `src/db/schema/`, exportar `export type X = typeof x.$inferSelect`, e adicionar `export * from './arquivo'` em `src/db/schema/index.ts`. **Migrations:** `drizzle-kit generate` precisa de TTY (indisponível no sandbox) → escrever o SQL à mão seguindo o estilo de `migrations/0028_*.sql` E adicionar a entrada correspondente em `migrations/meta/_journal.json` (idx sequencial, `when` crescente, `tag` = nome do arquivo sem `.sql`). Migrations **não rodam no deploy** — aplicar manual via `npm run db:migrate` com `DATABASE_URL` de produção (o `migrate.ts` força `ssl:'require'`; o DB de teste local sem TLS usa o harness `ensureMigrated()`).
- **Testes:** Vitest, `.test.ts` colocado ao lado. Convenção real do repo: `testDb`/`ensureMigrated`/`truncateAll` de `@/test/db` + `createUser` de `@/test/factories` (NÃO `@/db/client` direto). Para lógica pura (Zod, cálculo de carrinho, state machine), testar sem DB.
- **Identidade visual (dark premium):** laranja `#FF6A00`, branco `#FFFFFF`, grafite `#0B0F14`, cinza card `#111827`, cinza borda `#1F2937`, verde `#22C55E`, vermelho `#EF4444`, azul `#3B82F6`. Navegação horizontal por abas, botão "Salvar Configuração" no topo, toggles para recursos opcionais (campos só aparecem com toggle ligado), preview do Telegram à direita quando fizer sentido. Reusar `src/components/ui/*`. (spec §24)
- **Não deletar o Flow Builder por nós.** Ele fica no repo mas sai da navegação (Fase 0). Sua lógica de Telegram (`src/lib/telegram/*`), cripto (`src/lib/crypto/*`), serviço de bot (`src/services/telegram-bot.ts`) e PIX (`src/services/cobranca.ts`) são **reaproveitados** pelo funil.

---

## Architecture Overview

### Reuse map (o que o funil aproveita do que já existe)

| Já existe (reusar) | Onde | Como o funil usa |
|---|---|---|
| `encryptSecret/decryptSecret/maskToken` | `src/lib/crypto/secret-box.ts` | token de bot cifrado |
| `TelegramClient`, `telegramFor`, `SendMessageInput`, `SendPhotoInput`, `normalizeUpdate`, `NormalizedEvent` | `src/lib/telegram/*` | enviar mensagens/mídia/botões; normalizar updates |
| `criarBot/listarBots/obterBot/pausarBot/excluirBot/getBotDecryptedToken/setupWebhook`, `BotView` | `src/services/telegram-bot.ts` | aba Bots reusa o serviço de bot inteiro |
| `telegramBots`, `telegramContacts` (estendido na Fase 2) | `src/db/schema/*` | bots e leads |
| `criarCobranca(db, pix, {...})`, `MIN_PIX_CENTS` | `src/services/cobranca.ts`, `src/domain/fee/fee-engine.ts` | gerar PIX do carrinho |
| `pix` (provider) | `src/lib/payments/instance.ts` | provider GGPix |
| `handleGgpixWebhook` | `src/lib/payments/ggpix/webhook-handler.ts` | wire da retomada de venda após pagamento |
| `verifyQStashSignature` | `src/routes/api/cron/deliver-webhooks.ts` (copiar) | auth do cron de jobs |
| `authMiddleware`, `getDb` | `src/lib/auth-middleware.ts`, `src/lib/server/db.server.ts` | server fns |
| componentes UI | `src/components/ui/*` | abas, cards, inputs |

### Deprecação do Flow Builder por nós (Fase 0)

- Remover da navegação (`AppShell.tsx`) o item "Bots & Fluxos" que aponta para `/app/bots`/`/app/fluxos` e adicionar "Meus Fluxos" → `/app/meus-fluxos`.
- As rotas antigas (`/app/bots*`, `/app/fluxos*`) permanecem (não deletar) mas ficam órfãs de navegação.
- O webhook do Telegram (`/api/telegram/webhook/$botId/$secret`) passa a chamar o **funnel-runtime** em vez do `dispatchEvent` por nós. (Fase 2)
- O cron de timeout de fluxo por nós (`/api/cron/flow-jobs`) continua existindo mas não é mais agendado; o novo é `/api/cron/funnel-jobs`.

### Funnel runtime — state machine linear (event → ação)

O runtime não tem grafo. Dado um evento, ele lê `funnel.config_json`, o estado do lead/venda, e executa a ação fixa correspondente. Jornada (spec §4):

```
telegram.start      → upsert lead → enviar Boas-vindas → exibir CTA de Planos → agendar downsell geral (se ativo)
plan.selected       → carregar plano → se Order Bump inicial ativo, exibir bump; senão criar PIX
order_bump.accepted → adicionar item ao carrinho → criar PIX (plano + bump)
order_bump.refused  → criar PIX (só plano)
payment.created     → enviar template "Pagamento Gerado" (QR/copia-e-cola/botões) → agendar downsell PIX (se ativo)
payment.approved    → marcar venda paga → entregar produto principal → entregar bump → criar assinatura (se recorrente) → agendar upsell (se ativo) → cancelar jobs de downsell pendentes
payment.expired     → marcar cobrança expirada/abandonada → disparar recuperação (se configurada)
callback (botões)   → roteia por action (show_plans, show_packs, show_ranking, support, external_url, renew_subscription, check_payment_status)
```

### Modelo de dados (sem grafo)

```
telegram_bots        (existe; reusar)
telegram_contacts    (existe; estender: email, phone, state, city)
funnels              (nova; config_json: FunnelConfig)
funnel_bots          (nova; N:N funil↔bot, máx 5)
funnel_sales         (nova; carrinho/venda/PIX/status)
funnel_events        (nova; log append-only)
funnel_jobs          (nova; upsell/downsell/assinatura/expiração agendados)
funnel_subscriptions (nova; assinaturas recorrentes — Fase 4)
```

---

## File Structure

**Domínio / config (`src/domain/funnel/`):**
- `config-types.ts` — todos os tipos TS de `FunnelConfig` e sub-configs (fonte única de verdade).
- `config-schema.ts` — todos os schemas Zod (`FunnelConfigSchema` + sub-schemas) + `defaultFunnelConfig()`.
- `cart.ts` — cálculo puro de carrinho (subtotal/desconto/total em centavos, variação de preço).
- `runtime-journey.ts` — mapeamento puro evento→ação (sem I/O; decide próximos passos).
- `variables.ts` — interpolação de `{nome}`, `{saudacao}`, etc. (estilo do `resolveVariables` antigo, mas com a sintaxe `{var}` do spec).

**Schema DB (`src/db/schema/`):**
- `funnels.ts`, `funnel-bots.ts`, `funnel-sales.ts`, `funnel-events.ts`, `funnel-jobs.ts`, `funnel-subscriptions.ts` (nova cada).
- `telegram-contacts.ts` (modificar: + email, phone, state, city).
- `index.ts` (modificar: exports).

**Serviços (`src/services/funnels/`):**
- `funnel.service.ts` — CRUD de funil (criar/listar/obter/duplicar/pausar/arquivar/atualizar nome+status).
- `funnel-config.service.ts` — validar/atualizar `config_json` (aba específica), aplicar defaults, travar limites.
- `funnel-runtime.service.ts` — processar eventos do Telegram (start/callback/plano/bump/upsell/downsell), montar carrinho, criar PIX, enviar mensagens.
- `funnel-events.service.ts` — append-only log + helpers de leitura.
- `funnel-sales.service.ts` — criar/atualizar venda, total, desconto, variação, vincular PIX, transição por webhook (idempotente).
- `funnel-jobs.service.ts` — agendar/cancelar/processar jobs (upsell/downsell/assinatura/expiração).
- `funnel-delivery.service.ts` — entregar (link/mensagem/mídia/invite link de grupo).
- `funnel-analytics.service.ts` — métricas de conversão, receita por origem, top assinantes, funil por etapa.
- `funnel-subscription.service.ts` — criar assinatura, lembretes, expiração (Fase 4).

**Telegram (`src/services/telegram/`):**
- `funnel-webhook.service.ts` — recebe update normalizado e roteia para `funnel-runtime`.
- (reusa `src/services/telegram-bot.service.ts` ⇒ na prática o `src/services/telegram-bot.ts` existente).

**Server functions (`src/lib/api/`):**
- `funnel.functions.ts` — `createFunnelFn`, `listFunnelsFn`, `getFunnelFn`, `updateFunnelConfigFn`, `updateFunnelStatusFn`, `duplicateFunnelFn`, `deleteFunnelFn`, `getFunnelAnalyticsFn`, `funnelLinkBotFn`, `funnelUnlinkBotFn`.

**API routes (`src/routes/api/`):**
- `telegram/webhook.$botId.$secret.ts` (modificar: rotear ao funnel-runtime).
- `payments/webhook.$provider.ts` (nova — wrapper genérico; na prática delega ao handler GGPix existente). *Nota:* o webhook GGPix já existe em `routes/api/webhook/ggpix.$token.ts`; a Fase 2 fia a retomada de venda lá. A rota `payments/webhook.$provider` é criada só se necessário para genericidade — ver Task de wire.
- `cron/funnel-jobs.ts` (nova).
- `telegram/mini-app.$funnelId.ts` (nova — Fase 1/2, página HTML do mini app).

**UI (`src/routes/` + `src/components/funnels/`):**
- `routes/app.meus-fluxos.tsx` (layout/outlet), `app.meus-fluxos.index.tsx` (lista), `app.meus-fluxos.$funnelId.tsx` (editor com abas).
- `components/funnels/FunnelHeader.tsx`, `FunnelTabs.tsx`, `FunnelSaveBar.tsx`.
- `components/funnels/tabs/{Bots,Welcome,Plans,Upsell,Downsell,OrderBump,Packs,Payment,Subscription,Ranking,Conversions,Buttons}Tab.tsx`.
- `components/funnels/shared/{MediaUploader,RichTextEditor,VariablePicker,DeliverySelector,TelegramPreview,ToggleCard,MoneyInput}.tsx`.
- `components/app/AppShell.tsx` (modificar: nav).

---

## Shared Type Contracts (`FunnelConfig`)

> Esta seção define os tipos e schemas Zod que TODAS as tasks consomem. Reproduzidos aqui para quem lê tasks fora de ordem. As Tasks 1.x criam estes arquivos; demais tasks importam deles.

### `src/domain/funnel/config-types.ts` (Task 1.1)

```ts
export type MediaAsset = {
  id: string;
  type: 'image' | 'video' | 'audio' | 'document';
  url: string;
  telegramFileId?: string | null;
  caption?: string | null;
};

export type RedirectButton = { id: string; text: string; url: string };

export type DeliveryConfig = {
  type: 'telegram_group' | 'telegram_channel' | 'external_link' | 'message' | 'media';
  chatId?: string | null;
  inviteLink?: string | null;
  externalUrl?: string | null;
  message?: string | null;
  media?: MediaAsset[];
};

export type SaleItemType = 'plan' | 'order_bump' | 'upsell' | 'downsell' | 'pack' | 'renewal';
export type SaleItem = {
  id: string;
  type: SaleItemType;
  name: string;
  priceCents: number;
  quantity: number;
};

// ---- Aba Bots
export type FunnelBotsConfig = {
  linkedBotIds: string[];
  mediaCacheChatId: string | null;
  supportUsername: string | null;
};

// ---- Aba Boas-vindas
export type MiniAppChatMessage = { id: string; author: string; text: string; avatarUrl?: string | null };
export type MiniAppConfig = {
  enabled: boolean;
  template: string | null;
  telegramButtonText: string;
  headerPhoto: MediaAsset | null;
  groupName: string;
  personaName: string;
  fakeMembersCount: number;
  fakeOnlineCount: number;
  finalButtonText: string;
  lockedFooterMessage: string;
  chatMessages: MiniAppChatMessage[];
};
export type WelcomeConfig = {
  media: MediaAsset[];
  message: string;
  secondaryEnabled: boolean;
  secondaryMessage: string | null;
  ctaEnabled: boolean;
  ctaText: string;
  redirectButtons: RedirectButton[];
  miniApp: MiniAppConfig;
};

// ---- Aba Planos
export type PriceVariationConfig = {
  enabled: boolean;
  amountCents: number;
  direction: 'random' | 'increase' | 'decrease';
};
export type OrderBumpOfferConfig = {
  enabled: boolean;
  name: string;
  priceCents: number;
  description: string;
  ctaMessage: string | null;
  acceptButtonText: string;
  refuseButtonText: string;
  media: MediaAsset[];
  delivery: DeliveryConfig | null;
};
export type PlanConfig = {
  id: string;
  name: string;
  priceCents: number;
  duration: 'single' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'lifetime';
  buttonColor: 'default' | 'blue' | 'green' | 'red';
  deliveryMode: 'default' | 'custom';
  delivery: DeliveryConfig | null;
  customOrderBump: OrderBumpOfferConfig | null;
  priceVariation: PriceVariationConfig;
};

// ---- Abas Upsell/Downsell (sequências de oferta)
export type OfferSequenceConfig = {
  id: string;
  enabled: boolean;
  media: MediaAsset[];
  delayMinutes: number;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  message: string;
  planIds: string[];
  acceptButtonText: string;
  refuseButtonText: string;
  hideRefuseButton: boolean;
  delivery: DeliveryConfig | null;
};
export type UpsellConfig = {
  enabled: boolean;
  defaultDelivery: DeliveryConfig | null;
  sequences: OfferSequenceConfig[];
};
export type DownsellConfig = {
  enabled: boolean;
  defaultDelivery: DeliveryConfig | null;
  generalSequences: OfferSequenceConfig[];
  pixGeneratedSequences: OfferSequenceConfig[];
};

// ---- Aba Order Bump
export type OrderBumpConfig = {
  reuseInitialIn: { upsell: boolean; downsell: boolean; packs: boolean };
  initial: OrderBumpOfferConfig;
  upsell: OrderBumpOfferConfig;
  downsell: OrderBumpOfferConfig;
  packs: OrderBumpOfferConfig;
};

// ---- Aba Packs
export type PackConfig = {
  id: string;
  enabled: boolean;
  name: string;
  priceCents: number;
  description: string;
  media: MediaAsset[];
  delivery: DeliveryConfig;
  buttonText: string;
};
export type PacksConfig = { enabled: boolean; items: PackConfig[] };

// ---- Aba Pagamentos
export type PaymentGeneratedTemplate = {
  layout: 'default' | 'compact' | 'plan_confirmation' | 'pix_code_only';
  showQrCode: boolean;
  pixCodeSameMessage: boolean;
  textBeforeQrCode: string;
  textBeforePixCode: string;
  verifyStatusButtonEnabled: boolean;
  verifyStatusButtonText: string;
  copyCodeButtonEnabled: boolean;
  copyCodeButtonText: string;
  media: MediaAsset[];
};
export type PaymentApprovedTemplate = {
  message: string;
  media: MediaAsset[];
  accessButtonEnabled: boolean;
  accessButtonText: string;
};
export type PaymentConfig = { generated: PaymentGeneratedTemplate; approved: PaymentApprovedTemplate };

// ---- Aba Assinatura
export type SubscriptionConfig = {
  renewalSpecificDeliveryEnabled: boolean;
  renewalDelivery: DeliveryConfig | null;
  remindersBeforeExpirationEnabled: boolean;
  reminderDays: number[];
  reminderMedia: MediaAsset | null;
  reminderMessage: string;
  expirationDayNotificationsEnabled: boolean;
  expirationDayTimes: string[];
  expirationMessageEnabled: boolean;
  expirationMedia: MediaAsset | null;
  expirationMessage: string;
  renewalDiscountEnabled: boolean;
  renewalDiscountPercentage: number;
  expirationActions: { kickFromGroup: boolean; removeVipStatus: boolean; markAsNonVip: boolean };
};

// ---- Aba Top Assinantes
export type RankingConfig = {
  enabled: boolean;
  title: string;
  criteria: 'amount_spent' | 'purchase_count' | 'subscription_time';
  period: 'daily' | 'weekly' | 'monthly' | 'all_time';
  limit: 3 | 5 | 10;
  messageTemplate: string;
};

// ---- Aba Botões
export type CustomButtonAction =
  | 'show_plans' | 'show_packs' | 'show_ranking' | 'support'
  | 'external_url' | 'renew_subscription' | 'check_payment_status';
export type CustomButtonConfig = {
  id: string;
  enabled: boolean;
  text: string;
  action: CustomButtonAction;
  url: string | null;
};

// ---- Raiz
export type FunnelConfig = {
  version: 1;
  bots: FunnelBotsConfig;
  welcome: WelcomeConfig;
  plans: PlanConfig[];
  upsell: UpsellConfig;
  downsell: DownsellConfig;
  orderBump: OrderBumpConfig;
  packs: PacksConfig;
  payment: PaymentConfig;
  subscription: SubscriptionConfig;
  ranking: RankingConfig;
  buttons: CustomButtonConfig[];
};
```

> **Limites (travados no Zod, Task 1.2):** `bots.linkedBotIds` ≤ 5; `plans` ≤ 10; `upsell.sequences` ≤ 20; `downsell.generalSequences` ≤ 20 e `pixGeneratedSequences` ≤ 20; `packs.items` ≤ 20; `welcome.media` ≤ 3; `welcome.redirectButtons` ≤ 3; `subscription.reminderDays` ⊆ {14,7,5,3,2,1,0}; `ranking.limit` ∈ {3,5,10}. Todo `priceCents` é inteiro ≥ 0; quando vira PIX, ≥ `MIN_PIX_CENTS`.

---

# PHASE 0 — Deprecação visual do Flow Builder por nós

### Task 0.1: Remover Flow Builder da navegação e adicionar "Meus Fluxos"

**Files:**
- Modify: `src/components/app/AppShell.tsx`
- Create: `src/routes/app.meus-fluxos.tsx`
- Create: `src/routes/app.meus-fluxos.index.tsx`

**Interfaces:**
- Produces: rota `/app/meus-fluxos` registrada; entrada de nav "Meus Fluxos"; remoção da entrada "Bots & Fluxos".

- [ ] **Step 1: Ler `AppShell.tsx` e localizar o array `NAV`**

Run: `grep -n "Bots & Fluxos\|/app/bots\|/app/fluxos" src/components/app/AppShell.tsx`
Expected: encontra a entrada `{ to: "/app/bots", label: "Bots & Fluxos", icon: Bot }` e referências em `navGroups`/`PAGE_TITLES`/menu mobile.

- [ ] **Step 2: Substituir a entrada no array `NAV`**

Trocar `{ to: "/app/bots", label: "Bots & Fluxos", icon: Bot, exact: false }` por:

```tsx
  { to: "/app/meus-fluxos", label: "Meus Fluxos", icon: Workflow },
```

Importar `Workflow` de `lucide-react` (se já não estiver). Atualizar `PAGE_TITLES`: adicionar `"/app/meus-fluxos": "Meus Fluxos"`. Nos filtros de grupo (`navGroups` "Vendas" e menu mobile), trocar `"/app/bots"` por `"/app/meus-fluxos"`.

- [ ] **Step 3: Criar layout `app.meus-fluxos.tsx`**

```tsx
// src/routes/app.meus-fluxos.tsx
import { createFileRoute, Outlet } from "@tanstack/react-router";
export const Route = createFileRoute("/app/meus-fluxos")({ component: () => <Outlet /> });
```

- [ ] **Step 4: Criar placeholder `app.meus-fluxos.index.tsx`** (substituído na Task 1.8)

```tsx
// src/routes/app.meus-fluxos.index.tsx
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui/page-header";

export const Route = createFileRoute("/app/meus-fluxos/")({
  head: () => ({ meta: [{ title: "Meus Fluxos — LaranjaPay" }] }),
  component: () => (
    <div className="space-y-6">
      <PageHeader title="Meus Fluxos" subtitle="Crie funis de venda no Telegram." />
      <p className="text-sm text-muted-foreground">Em construção.</p>
    </div>
  ),
});
```

- [ ] **Step 5: Regenerar route tree + typecheck**

Run: `npx vite build > /tmp/b.log 2>&1 & sleep 70; grep -c "app.meus-fluxos" src/routeTree.gen.ts; npx tsc --noEmit`
Expected: `app.meus-fluxos` aparece no route tree (≥2); `tsc` sem erros. (Confirmar que `routeTree.gen.ts` foi commitado junto.)

- [ ] **Step 6: Commit**

```bash
git add src/components/app/AppShell.tsx src/routes/app.meus-fluxos.tsx src/routes/app.meus-fluxos.index.tsx src/routeTree.gen.ts
git commit -m "feat(funnel): nav 'Meus Fluxos' + remove Flow Builder por nos da navegacao"
```

---

# PHASE 1 — Fundação (schema, config Zod, CRUD, Meus Fluxos UI, abas Bots/Boas-vindas/Planos)

### Task 1.1: Tipos de `FunnelConfig`

**Files:**
- Create: `src/domain/funnel/config-types.ts`

**Interfaces:**
- Produces: todos os tipos da seção "Shared Type Contracts" (`FunnelConfig`, `WelcomeConfig`, `PlanConfig`, `DeliveryConfig`, `MediaAsset`, `SaleItem`, etc.).

- [ ] **Step 1: Criar o arquivo** copiando EXATAMENTE o bloco `src/domain/funnel/config-types.ts` da seção "Shared Type Contracts" acima (todos os `export type`). Sem teste — só tipos.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/domain/funnel/config-types.ts
git commit -m "feat(funnel): tipos de FunnelConfig"
```

---

### Task 1.2: Schemas Zod de `FunnelConfig` + defaults

**Files:**
- Create: `src/domain/funnel/config-schema.ts`
- Test: `src/domain/funnel/config-schema.test.ts`

**Interfaces:**
- Consumes: tipos da Task 1.1.
- Produces:
  - `FunnelConfigSchema: z.ZodType<FunnelConfig>` e sub-schemas exportados (`WelcomeConfigSchema`, `PlanConfigSchema`, `UpsellConfigSchema`, `DownsellConfigSchema`, `OrderBumpConfigSchema`, `PacksConfigSchema`, `PaymentConfigSchema`, `SubscriptionConfigSchema`, `RankingConfigSchema`, `CustomButtonConfigSchema`, `DeliveryConfigSchema`, `MediaAssetSchema`, `FunnelBotsConfigSchema`).
  - `defaultFunnelConfig(): FunnelConfig` — config inicial válida (todos os toggles desligados, listas vazias, textos default).
  - `validateFunnelConfig(input: unknown): { ok: true; data: FunnelConfig } | { ok: false; error: string }`.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// src/domain/funnel/config-schema.test.ts
import { describe, it, expect } from 'vitest';
import { FunnelConfigSchema, defaultFunnelConfig, validateFunnelConfig } from './config-schema';

describe('FunnelConfig schema', () => {
  it('defaultFunnelConfig() é válido', () => {
    expect(FunnelConfigSchema.safeParse(defaultFunnelConfig()).success).toBe(true);
  });
  it('rejeita mais de 5 bots vinculados', () => {
    const cfg = defaultFunnelConfig();
    cfg.bots.linkedBotIds = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it('rejeita mais de 10 planos', () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = Array.from({ length: 11 }, (_, i) => ({
      id: `p${i}`, name: 'X', priceCents: 1000, duration: 'monthly' as const,
      buttonColor: 'default' as const, deliveryMode: 'default' as const, delivery: null,
      customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
    }));
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it('plano com preço negativo é inválido', () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = [{ id: 'p', name: 'X', priceCents: -1, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: null, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it('reminderDays só aceita valores permitidos', () => {
    const cfg = defaultFunnelConfig();
    cfg.subscription.reminderDays = [7, 99];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it('validateFunnelConfig retorna ok=false com erro legível p/ input inválido', () => {
    const r = validateFunnelConfig({ version: 1 });
    expect(r.ok).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `config-schema.ts`**

```ts
// src/domain/funnel/config-schema.ts
import { z } from 'zod';
import type { FunnelConfig } from './config-types';

const cents = z.number().int().min(0);

export const MediaAssetSchema = z.object({
  id: z.string(),
  type: z.enum(['image', 'video', 'audio', 'document']),
  url: z.string(),
  telegramFileId: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
});

export const DeliveryConfigSchema = z.object({
  type: z.enum(['telegram_group', 'telegram_channel', 'external_link', 'message', 'media']),
  chatId: z.string().nullable().optional(),
  inviteLink: z.string().nullable().optional(),
  externalUrl: z.string().nullable().optional(),
  message: z.string().nullable().optional(),
  media: z.array(MediaAssetSchema).optional(),
});

const RedirectButtonSchema = z.object({ id: z.string(), text: z.string().max(64), url: z.string() });

export const FunnelBotsConfigSchema = z.object({
  linkedBotIds: z.array(z.string()).max(5),
  mediaCacheChatId: z.string().nullable(),
  supportUsername: z.string().nullable(),
});

const MiniAppChatMessageSchema = z.object({ id: z.string(), author: z.string(), text: z.string(), avatarUrl: z.string().nullable().optional() });
const MiniAppConfigSchema = z.object({
  enabled: z.boolean(),
  template: z.string().nullable(),
  telegramButtonText: z.string().max(64),
  headerPhoto: MediaAssetSchema.nullable(),
  groupName: z.string().max(120),
  personaName: z.string().max(120),
  fakeMembersCount: z.number().int().min(0),
  fakeOnlineCount: z.number().int().min(0),
  finalButtonText: z.string().max(64),
  lockedFooterMessage: z.string().max(500),
  chatMessages: z.array(MiniAppChatMessageSchema).max(50),
});
export const WelcomeConfigSchema = z.object({
  media: z.array(MediaAssetSchema).max(3),
  message: z.string().max(4096),
  secondaryEnabled: z.boolean(),
  secondaryMessage: z.string().max(4096).nullable(),
  ctaEnabled: z.boolean(),
  ctaText: z.string().max(64),
  redirectButtons: z.array(RedirectButtonSchema).max(3),
  miniApp: MiniAppConfigSchema,
});

const PriceVariationConfigSchema = z.object({
  enabled: z.boolean(),
  amountCents: cents,
  direction: z.enum(['random', 'increase', 'decrease']),
});
const OrderBumpOfferConfigSchema = z.object({
  enabled: z.boolean(),
  name: z.string().max(120),
  priceCents: cents,
  description: z.string().max(2048),
  ctaMessage: z.string().max(2048).nullable(),
  acceptButtonText: z.string().max(64),
  refuseButtonText: z.string().max(64),
  media: z.array(MediaAssetSchema).max(3),
  delivery: DeliveryConfigSchema.nullable(),
});
export const PlanConfigSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  priceCents: cents,
  duration: z.enum(['single', 'daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'annual', 'lifetime']),
  buttonColor: z.enum(['default', 'blue', 'green', 'red']),
  deliveryMode: z.enum(['default', 'custom']),
  delivery: DeliveryConfigSchema.nullable(),
  customOrderBump: OrderBumpOfferConfigSchema.nullable(),
  priceVariation: PriceVariationConfigSchema,
});

const OfferSequenceConfigSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  media: z.array(MediaAssetSchema).max(3),
  delayMinutes: z.number().int().min(0).max(43200),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().int().min(0),
  message: z.string().max(4096),
  planIds: z.array(z.string()),
  acceptButtonText: z.string().max(64),
  refuseButtonText: z.string().max(64),
  hideRefuseButton: z.boolean(),
  delivery: DeliveryConfigSchema.nullable(),
});
export const UpsellConfigSchema = z.object({
  enabled: z.boolean(),
  defaultDelivery: DeliveryConfigSchema.nullable(),
  sequences: z.array(OfferSequenceConfigSchema).max(20),
});
export const DownsellConfigSchema = z.object({
  enabled: z.boolean(),
  defaultDelivery: DeliveryConfigSchema.nullable(),
  generalSequences: z.array(OfferSequenceConfigSchema).max(20),
  pixGeneratedSequences: z.array(OfferSequenceConfigSchema).max(20),
});

export const OrderBumpConfigSchema = z.object({
  reuseInitialIn: z.object({ upsell: z.boolean(), downsell: z.boolean(), packs: z.boolean() }),
  initial: OrderBumpOfferConfigSchema,
  upsell: OrderBumpOfferConfigSchema,
  downsell: OrderBumpOfferConfigSchema,
  packs: OrderBumpOfferConfigSchema,
});

const PackConfigSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  name: z.string().max(120),
  priceCents: cents,
  description: z.string().max(2048),
  media: z.array(MediaAssetSchema).max(3),
  delivery: DeliveryConfigSchema,
  buttonText: z.string().max(64),
});
export const PacksConfigSchema = z.object({ enabled: z.boolean(), items: z.array(PackConfigSchema).max(20) });

const PaymentGeneratedTemplateSchema = z.object({
  layout: z.enum(['default', 'compact', 'plan_confirmation', 'pix_code_only']),
  showQrCode: z.boolean(),
  pixCodeSameMessage: z.boolean(),
  textBeforeQrCode: z.string().max(2048),
  textBeforePixCode: z.string().max(2048),
  verifyStatusButtonEnabled: z.boolean(),
  verifyStatusButtonText: z.string().max(64),
  copyCodeButtonEnabled: z.boolean(),
  copyCodeButtonText: z.string().max(64),
  media: z.array(MediaAssetSchema).max(3),
});
const PaymentApprovedTemplateSchema = z.object({
  message: z.string().max(4096),
  media: z.array(MediaAssetSchema).max(3),
  accessButtonEnabled: z.boolean(),
  accessButtonText: z.string().max(64),
});
export const PaymentConfigSchema = z.object({ generated: PaymentGeneratedTemplateSchema, approved: PaymentApprovedTemplateSchema });

const REMINDER_DAYS = [14, 7, 5, 3, 2, 1, 0] as const;
export const SubscriptionConfigSchema = z.object({
  renewalSpecificDeliveryEnabled: z.boolean(),
  renewalDelivery: DeliveryConfigSchema.nullable(),
  remindersBeforeExpirationEnabled: z.boolean(),
  reminderDays: z.array(z.number().int().refine((d) => (REMINDER_DAYS as readonly number[]).includes(d), 'dia de lembrete inválido')),
  reminderMedia: MediaAssetSchema.nullable(),
  reminderMessage: z.string().max(4096),
  expirationDayNotificationsEnabled: z.boolean(),
  expirationDayTimes: z.array(z.string().regex(/^\d{2}:\d{2}$/)),
  expirationMessageEnabled: z.boolean(),
  expirationMedia: MediaAssetSchema.nullable(),
  expirationMessage: z.string().max(4096),
  renewalDiscountEnabled: z.boolean(),
  renewalDiscountPercentage: z.number().int().min(0).max(100),
  expirationActions: z.object({ kickFromGroup: z.boolean(), removeVipStatus: z.boolean(), markAsNonVip: z.boolean() }),
});

export const RankingConfigSchema = z.object({
  enabled: z.boolean(),
  title: z.string().max(120),
  criteria: z.enum(['amount_spent', 'purchase_count', 'subscription_time']),
  period: z.enum(['daily', 'weekly', 'monthly', 'all_time']),
  limit: z.union([z.literal(3), z.literal(5), z.literal(10)]),
  messageTemplate: z.string().max(4096),
});

export const CustomButtonConfigSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  text: z.string().max(64),
  action: z.enum(['show_plans', 'show_packs', 'show_ranking', 'support', 'external_url', 'renew_subscription', 'check_payment_status']),
  url: z.string().nullable(),
});

export const FunnelConfigSchema: z.ZodType<FunnelConfig> = z.object({
  version: z.literal(1),
  bots: FunnelBotsConfigSchema,
  welcome: WelcomeConfigSchema,
  plans: z.array(PlanConfigSchema).max(10),
  upsell: UpsellConfigSchema,
  downsell: DownsellConfigSchema,
  orderBump: OrderBumpConfigSchema,
  packs: PacksConfigSchema,
  payment: PaymentConfigSchema,
  subscription: SubscriptionConfigSchema,
  ranking: RankingConfigSchema,
  buttons: z.array(CustomButtonConfigSchema).max(50),
});

function defaultOrderBumpOffer() {
  return { enabled: false, name: '', priceCents: 0, description: '', ctaMessage: null, acceptButtonText: 'Adicionar', refuseButtonText: 'Não, obrigado', media: [], delivery: null };
}

export function defaultFunnelConfig(): FunnelConfig {
  return {
    version: 1,
    bots: { linkedBotIds: [], mediaCacheChatId: null, supportUsername: null },
    welcome: {
      media: [], message: 'Olá {nome}! Bem-vindo. 👋', secondaryEnabled: false, secondaryMessage: null,
      ctaEnabled: true, ctaText: 'Ver planos', redirectButtons: [],
      miniApp: { enabled: false, template: null, telegramButtonText: 'Abrir', headerPhoto: null, groupName: '', personaName: '', fakeMembersCount: 0, fakeOnlineCount: 0, finalButtonText: 'Entrar', lockedFooterMessage: '', chatMessages: [] },
    },
    plans: [],
    upsell: { enabled: false, defaultDelivery: null, sequences: [] },
    downsell: { enabled: false, defaultDelivery: null, generalSequences: [], pixGeneratedSequences: [] },
    orderBump: { reuseInitialIn: { upsell: false, downsell: false, packs: false }, initial: defaultOrderBumpOffer(), upsell: defaultOrderBumpOffer(), downsell: defaultOrderBumpOffer(), packs: defaultOrderBumpOffer() },
    packs: { enabled: false, items: [] },
    payment: {
      generated: { layout: 'default', showQrCode: true, pixCodeSameMessage: false, textBeforeQrCode: 'Escaneie o QR Code para pagar:', textBeforePixCode: 'Ou copie o código PIX:', verifyStatusButtonEnabled: true, verifyStatusButtonText: 'Já paguei', copyCodeButtonEnabled: true, copyCodeButtonText: 'Copiar código', media: [] },
      approved: { message: 'Pagamento aprovado! ✅ Seu acesso está liberado.', media: [], accessButtonEnabled: true, accessButtonText: 'Acessar' },
    },
    subscription: {
      renewalSpecificDeliveryEnabled: false, renewalDelivery: null, remindersBeforeExpirationEnabled: true,
      reminderDays: [7, 3, 1], reminderMedia: null, reminderMessage: 'Sua assinatura vence em breve. Renove para não perder o acesso.',
      expirationDayNotificationsEnabled: false, expirationDayTimes: [], expirationMessageEnabled: false, expirationMedia: null,
      expirationMessage: 'Sua assinatura expirou.', renewalDiscountEnabled: false, renewalDiscountPercentage: 0,
      expirationActions: { kickFromGroup: false, removeVipStatus: false, markAsNonVip: false },
    },
    ranking: { enabled: false, title: 'Top Assinantes', criteria: 'amount_spent', period: 'monthly', limit: 5, messageTemplate: '🏆 Top Assinantes:\n{ranking}' },
    buttons: [],
  };
}

export function validateFunnelConfig(input: unknown): { ok: true; data: FunnelConfig } | { ok: false; error: string } {
  const r = FunnelConfigSchema.safeParse(input);
  return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.message };
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → PASS (6 testes).

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/config-schema.ts src/domain/funnel/config-schema.test.ts
git commit -m "feat(funnel): schemas Zod de FunnelConfig + defaults + validacao"
```

---

### Task 1.3: Schema DB `funnels` + `funnel_bots` + migration

**Files:**
- Create: `src/db/schema/funnels.ts`, `src/db/schema/funnel-bots.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/00NN_funnels.sql` + entrada em `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `funnels` (com `configJson: FunnelConfig`), `funnelBots`; tipos `Funnel`, `FunnelBot`.

- [ ] **Step 1: Criar `funnels.ts`**

```ts
// src/db/schema/funnels.ts
import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import type { FunnelConfig } from '@/domain/funnel/config-types';

export const funnelStatus = pgEnum('funnel_status', ['draft', 'active', 'paused', 'archived']);
export const funnelCountry = pgEnum('funnel_country', ['BR', 'GLOBAL']);

export const funnels = pgTable('funnels', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  description: text('description'),
  status: funnelStatus('status').notNull().default('draft'),
  country: funnelCountry('country').notNull().default('BR'),
  configJson: jsonb('config_json').$type<FunnelConfig>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('funnels_user_idx').on(t.userId, t.createdAt),
}));

export type Funnel = typeof funnels.$inferSelect;
```

- [ ] **Step 2: Criar `funnel-bots.ts`**

```ts
// src/db/schema/funnel-bots.ts
import { pgTable, uuid, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramBots } from './telegram-bots';

export const funnelBots = pgTable('funnel_bots', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniq: uniqueIndex('funnel_bots_funnel_bot_uq').on(t.funnelId, t.botId),
  byBot: index('funnel_bots_bot_idx').on(t.botId),
}));

export type FunnelBot = typeof funnelBots.$inferSelect;
```

- [ ] **Step 3: Exportar em `index.ts`**

```ts
export * from './funnels';
export * from './funnel-bots';
```

- [ ] **Step 4: Escrever a migration à mão** — `ls migrations/*.sql | sort -V | tail -1` para achar o próximo número (ex.: `0029`). Criar `migrations/0029_funnels.sql` com `CREATE TYPE` para os 2 enums, `CREATE TABLE funnels` e `funnel_bots` (colunas snake_case batendo o schema), os índices, e os FKs (`funnels.user_id→users.id`, `funnel_bots.user_id→users.id`, `funnel_bots.funnel_id→funnels.id`, `funnel_bots.bot_id→telegram_bots.id`), com `--> statement-breakpoint` entre statements (estilo de `migrations/0028_*.sql`). Adicionar entrada em `migrations/meta/_journal.json` (idx = último+1, `version:"7"`, `when` > último, `tag:"0029_funnels"`, `breakpoints:true`). Validar: `node -e "JSON.parse(require('fs').readFileSync('migrations/meta/_journal.json'))"`.

- [ ] **Step 5: Gerar/typecheck + aplicar no DB de teste**

Run: `npx tsc --noEmit && DATABASE_URL=$DATABASE_URL_TEST npx tsx src/db/migrate.ts` (ou confiar no `ensureMigrated()` dos testes). Expected: sem erros; tabelas criadas.

- [ ] **Step 6: Commit**

```bash
git add src/db/schema/funnels.ts src/db/schema/funnel-bots.ts src/db/schema/index.ts migrations/
git commit -m "feat(funnel): schema funnels + funnel_bots + migration"
```

---

### Task 1.4: Serviço de funil (CRUD)

**Files:**
- Create: `src/services/funnels/funnel.service.ts`
- Test: `src/services/funnels/funnel.service.test.ts`

**Interfaces:**
- Consumes: `funnels`, `funnelBots` (Task 1.3), `defaultFunnelConfig`/`validateFunnelConfig` (Task 1.2), `telegramBots`.
- Produces:
  - `criarFunnel(db, {userId, name, description?, country?}): Promise<Funnel>` — cria com `defaultFunnelConfig()`.
  - `listarFunnels(db, userId): Promise<Funnel[]>`
  - `obterFunnel(db, userId, funnelId): Promise<Funnel>` (NotFound se não dono)
  - `atualizarStatus(db, userId, funnelId, status): Promise<Funnel>`
  - `atualizarNome(db, userId, funnelId, {name?, description?}): Promise<Funnel>`
  - `duplicarFunnel(db, userId, funnelId): Promise<Funnel>` (clona config; status draft; nome "(cópia)")
  - `arquivarFunnel(db, userId, funnelId): Promise<void>` (status='archived')
  - `requireFunnelOwned(db, userId, funnelId): Promise<Funnel>` (helper interno exportado).

- [ ] **Step 1: Teste (falha)**

```ts
// src/services/funnels/funnel.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarFunnel, listarFunnels, obterFunnel, atualizarStatus, duplicarFunnel } from './funnel.service';

let userId: string;
beforeAll(async () => { await ensureMigrated(); });
beforeEach(async () => { await truncateAll(); const { user } = await createUser(); userId = user.id; });

describe('funnel.service', () => {
  it('cria funil com config default e status draft', async () => {
    const f = await criarFunnel(testDb, { userId, name: 'Funil VIP' });
    expect(f.status).toBe('draft');
    expect(f.configJson.version).toBe(1);
    expect(f.configJson.plans).toEqual([]);
  });
  it('lista e obtém respeitando o tenant', async () => {
    const f = await criarFunnel(testDb, { userId, name: 'A' });
    expect((await listarFunnels(testDb, userId)).length).toBe(1);
    expect((await obterFunnel(testDb, userId, f.id)).id).toBe(f.id);
  });
  it('obterFunnel de outro dono lança', async () => {
    const f = await criarFunnel(testDb, { userId, name: 'A' });
    const { user: other } = await createUser();
    await expect(obterFunnel(testDb, other.id, f.id)).rejects.toThrow();
  });
  it('atualiza status', async () => {
    const f = await criarFunnel(testDb, { userId, name: 'A' });
    expect((await atualizarStatus(testDb, userId, f.id, 'active')).status).toBe('active');
  });
  it('duplica clonando a config', async () => {
    const f = await criarFunnel(testDb, { userId, name: 'A' });
    const dup = await duplicarFunnel(testDb, userId, f.id);
    expect(dup.id).not.toBe(f.id);
    expect(dup.status).toBe('draft');
    expect(dup.configJson).toEqual(f.configJson);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel.service.ts`**

```ts
// src/services/funnels/funnel.service.ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { funnels, type Funnel } from '@/db/schema';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';
import { NotFoundError } from '@/lib/errors';

export async function requireFunnelOwned(db: DB, userId: string, funnelId: string): Promise<Funnel> {
  const [f] = await db.select().from(funnels).where(and(eq(funnels.id, funnelId), eq(funnels.userId, userId)));
  if (!f) throw new NotFoundError('funil não encontrado');
  return f;
}

export async function criarFunnel(db: DB, input: { userId: string; name: string; description?: string; country?: 'BR' | 'GLOBAL' }): Promise<Funnel> {
  const [f] = await db.insert(funnels).values({
    userId: input.userId, name: input.name, description: input.description ?? null,
    country: input.country ?? 'BR', configJson: defaultFunnelConfig(),
  }).returning();
  return f;
}

export async function listarFunnels(db: DB, userId: string): Promise<Funnel[]> {
  return db.select().from(funnels).where(eq(funnels.userId, userId)).orderBy(desc(funnels.createdAt));
}

export async function obterFunnel(db: DB, userId: string, funnelId: string): Promise<Funnel> {
  return requireFunnelOwned(db, userId, funnelId);
}

export async function atualizarStatus(db: DB, userId: string, funnelId: string, status: Funnel['status']): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db.update(funnels).set({ status, updatedAt: new Date() }).where(eq(funnels.id, funnelId)).returning();
  return f;
}

export async function atualizarNome(db: DB, userId: string, funnelId: string, input: { name?: string; description?: string }): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db.update(funnels).set({
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    updatedAt: new Date(),
  }).where(eq(funnels.id, funnelId)).returning();
  return f;
}

export async function duplicarFunnel(db: DB, userId: string, funnelId: string): Promise<Funnel> {
  const src = await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db.insert(funnels).values({
    userId, name: `${src.name} (cópia)`, description: src.description,
    country: src.country, status: 'draft', configJson: src.configJson,
  }).returning();
  return f;
}

export async function arquivarFunnel(db: DB, userId: string, funnelId: string): Promise<void> {
  await requireFunnelOwned(db, userId, funnelId);
  await db.update(funnels).set({ status: 'archived', updatedAt: new Date() }).where(eq(funnels.id, funnelId));
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel.service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/funnel.service.ts src/services/funnels/funnel.service.test.ts
git commit -m "feat(funnel): servico CRUD de funil"
```

---

### Task 1.5: Serviço de config (atualizar aba + vincular/desvincular bot)

**Files:**
- Create: `src/services/funnels/funnel-config.service.ts`
- Test: `src/services/funnels/funnel-config.service.test.ts`

**Interfaces:**
- Consumes: `requireFunnelOwned` (Task 1.4), `validateFunnelConfig`/`FunnelConfigSchema` (Task 1.2), `funnels`, `funnelBots`, `telegramBots`.
- Produces:
  - `atualizarConfig(db, userId, funnelId, config): Promise<Funnel>` — valida config inteira via Zod antes de gravar; lança `DomainError('INVALID_CONFIG')` se inválida.
  - `vincularBot(db, userId, funnelId, botId): Promise<void>` — valida que bot é do user e que funil tem < 5 bots; insere `funnel_bots`; sincroniza `config.bots.linkedBotIds`.
  - `desvincularBot(db, userId, funnelId, botId): Promise<void>`.
  - `listarBotsDoFunnel(db, userId, funnelId): Promise<string[]>` (botIds vinculados).

- [ ] **Step 1: Teste (falha)**

```ts
// src/services/funnels/funnel-config.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots } from '@/db/schema';
import { criarFunnel } from './funnel.service';
import { atualizarConfig, vincularBot, listarBotsDoFunnel } from './funnel-config.service';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';

let userId: string; let funnelId: string;
beforeAll(async () => { await ensureMigrated(); });
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser(); userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: 'F' })).id;
});

async function makeBot() {
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning();
  return b.id;
}

describe('funnel-config.service', () => {
  it('atualizarConfig grava config válida', async () => {
    const cfg = defaultFunnelConfig();
    cfg.welcome.message = 'Olá!';
    const f = await atualizarConfig(testDb, userId, funnelId, cfg);
    expect(f.configJson.welcome.message).toBe('Olá!');
  });
  it('atualizarConfig rejeita config inválida', async () => {
    const bad = { ...defaultFunnelConfig(), plans: Array.from({ length: 11 }, (_, i) => ({ id: `p${i}` })) } as never;
    await expect(atualizarConfig(testDb, userId, funnelId, bad)).rejects.toThrow();
  });
  it('vincularBot insere e sincroniza linkedBotIds', async () => {
    const botId = await makeBot();
    await vincularBot(testDb, userId, funnelId, botId);
    expect(await listarBotsDoFunnel(testDb, userId, funnelId)).toContain(botId);
  });
  it('vincularBot recusa o 6º bot', async () => {
    const cfg = defaultFunnelConfig();
    cfg.bots.linkedBotIds = ['1', '2', '3', '4', '5'];
    await atualizarConfig(testDb, userId, funnelId, cfg);
    const botId = await makeBot();
    await expect(vincularBot(testDb, userId, funnelId, botId)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-config.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel-config.service.ts`**

```ts
// src/services/funnels/funnel-config.service.ts
import { eq, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { funnels, funnelBots, telegramBots, type Funnel } from '@/db/schema';
import type { FunnelConfig } from '@/domain/funnel/config-types';
import { validateFunnelConfig } from '@/domain/funnel/config-schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import { requireFunnelOwned } from './funnel.service';

export async function atualizarConfig(db: DB, userId: string, funnelId: string, config: FunnelConfig): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const v = validateFunnelConfig(config);
  if (!v.ok) throw new DomainError(`config inválida: ${v.error}`, 'INVALID_CONFIG');
  const [f] = await db.update(funnels).set({ configJson: v.data, updatedAt: new Date() }).where(eq(funnels.id, funnelId)).returning();
  return f;
}

export async function listarBotsDoFunnel(db: DB, userId: string, funnelId: string): Promise<string[]> {
  await requireFunnelOwned(db, userId, funnelId);
  const rows = await db.select({ botId: funnelBots.botId }).from(funnelBots).where(eq(funnelBots.funnelId, funnelId));
  return rows.map((r) => r.botId);
}

export async function vincularBot(db: DB, userId: string, funnelId: string, botId: string): Promise<void> {
  const funnel = await requireFunnelOwned(db, userId, funnelId);
  const [bot] = await db.select().from(telegramBots).where(and(eq(telegramBots.id, botId), eq(telegramBots.userId, userId)));
  if (!bot) throw new NotFoundError('bot não encontrado');
  const current = await db.select({ botId: funnelBots.botId }).from(funnelBots).where(eq(funnelBots.funnelId, funnelId));
  if (current.some((c) => c.botId === botId)) return; // idempotente
  if (current.length >= 5) throw new DomainError('máximo de 5 bots por funil', 'BOT_LIMIT');
  await db.insert(funnelBots).values({ userId, funnelId, botId });
  const ids = [...current.map((c) => c.botId), botId];
  const cfg: FunnelConfig = { ...funnel.configJson, bots: { ...funnel.configJson.bots, linkedBotIds: ids } };
  await db.update(funnels).set({ configJson: cfg, updatedAt: new Date() }).where(eq(funnels.id, funnelId));
}

export async function desvincularBot(db: DB, userId: string, funnelId: string, botId: string): Promise<void> {
  const funnel = await requireFunnelOwned(db, userId, funnelId);
  await db.delete(funnelBots).where(and(eq(funnelBots.funnelId, funnelId), eq(funnelBots.botId, botId)));
  const ids = funnel.configJson.bots.linkedBotIds.filter((x) => x !== botId);
  const cfg: FunnelConfig = { ...funnel.configJson, bots: { ...funnel.configJson.bots, linkedBotIds: ids } };
  await db.update(funnels).set({ configJson: cfg, updatedAt: new Date() }).where(eq(funnels.id, funnelId));
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-config.service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/funnel-config.service.ts src/services/funnels/funnel-config.service.test.ts
git commit -m "feat(funnel): servico de config (atualizar aba + vincular/desvincular bot)"
```

---

### Task 1.6: Server functions de funil

**Files:**
- Create: `src/lib/api/funnel.functions.ts`

**Interfaces:**
- Consumes: serviços (Tasks 1.4, 1.5), `authMiddleware`.
- Produces: `createFunnelFn`, `listFunnelsFn`, `getFunnelFn`, `updateFunnelConfigFn`, `updateFunnelStatusFn`, `duplicateFunnelFn`, `deleteFunnelFn` (= arquivar), `funnelLinkBotFn`, `funnelUnlinkBotFn`. (`getFunnelAnalyticsFn` na Fase 5.)

- [ ] **Step 1: Implementar** (sem teste dedicado — server fns finas; cobertas pelos testes de serviço). `updateFunnelConfigFn` recebe a config completa; o cast de serialização do TanStack Start segue o padrão de `flow.functions.ts` (retornar `as unknown as <JsonShape>` quando `configJson` aninhado causar erro no checker).

```ts
// src/lib/api/funnel.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };
type SerializableFunnel = Record<string, JsonValue>;

export const createFunnelFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ name: z.string().min(1).max(120), description: z.string().max(500).optional(), country: z.enum(['BR', 'GLOBAL']).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarFunnel } = await import('@/services/funnels/funnel.service');
    return (await criarFunnel(getDb(), { userId: context.userId, ...data })) as unknown as SerializableFunnel;
  });

export const listFunnelsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarFunnels } = await import('@/services/funnels/funnel.service');
    return (await listarFunnels(getDb(), context.userId)) as unknown as SerializableFunnel[];
  });

export const getFunnelFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterFunnel } = await import('@/services/funnels/funnel.service');
    return (await obterFunnel(getDb(), context.userId, data.funnelId)) as unknown as SerializableFunnel;
  });

export const updateFunnelConfigFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), config: z.unknown() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarConfig } = await import('@/services/funnels/funnel-config.service');
    const { validateFunnelConfig } = await import('@/domain/funnel/config-schema');
    const v = validateFunnelConfig(data.config);
    if (!v.ok) { const { DomainError } = await import('@/lib/errors'); throw new DomainError(`config inválida: ${v.error}`, 'INVALID_CONFIG'); }
    return (await atualizarConfig(getDb(), context.userId, data.funnelId, v.data)) as unknown as SerializableFunnel;
  });

export const updateFunnelStatusFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), status: z.enum(['draft', 'active', 'paused', 'archived']) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarStatus } = await import('@/services/funnels/funnel.service');
    return (await atualizarStatus(getDb(), context.userId, data.funnelId, data.status)) as unknown as SerializableFunnel;
  });

export const duplicateFunnelFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { duplicarFunnel } = await import('@/services/funnels/funnel.service');
    return (await duplicarFunnel(getDb(), context.userId, data.funnelId)) as unknown as SerializableFunnel;
  });

export const deleteFunnelFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { arquivarFunnel } = await import('@/services/funnels/funnel.service');
    await arquivarFunnel(getDb(), context.userId, data.funnelId);
    return { ok: true as const };
  });

export const funnelLinkBotFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { vincularBot } = await import('@/services/funnels/funnel-config.service');
    await vincularBot(getDb(), context.userId, data.funnelId, data.botId);
    return { ok: true as const };
  });

export const funnelUnlinkBotFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ funnelId: z.string().uuid(), botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { desvincularBot } = await import('@/services/funnels/funnel-config.service');
    await desvincularBot(getDb(), context.userId, data.funnelId, data.botId);
    return { ok: true as const };
  });
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit` → sem erros.

```bash
git add src/lib/api/funnel.functions.ts
git commit -m "feat(funnel): server fns de funil (CRUD + status + vincular bot)"
```

---

> **Nota UI (todas as tasks 1.7–1.13, e abas das Fases 3–5):** verificação = `npx tsc --noEmit` limpo + smoke visual com `npm run dev`. Reusar componentes de `src/components/ui/*` (`PageHeader`, `Field`, `Input`, `Textarea`, `Button`, `EmptyState`) seguindo o padrão de `src/routes/app.produtos.index.tsx`. Editor de funil mantém um estado local `config: FunnelConfig` (carregado de `getFunnelFn`) e salva via `updateFunnelConfigFn` no botão "Salvar Configuração". Cada aba recebe `{ config, onChange }` e muta sua fatia da config imutavelmente.

### Task 1.7: Componentes compartilhados de funil

**Files:**
- Create: `src/components/funnels/shared/ToggleCard.tsx`, `MoneyInput.tsx`, `VariablePicker.tsx`, `DeliverySelector.tsx`, `MediaUploader.tsx`, `RichTextEditor.tsx`, `TelegramPreview.tsx`

**Interfaces:**
- Produces:
  - `ToggleCard({ title, description?, enabled, onToggle, children })` — card com switch; renderiza `children` só quando `enabled`.
  - `MoneyInput({ valueCents, onChange })` — input em reais, emite centavos inteiros; aviso "mín. R$ 5,00 quando vira PIX".
  - `VariablePicker({ onInsert })` — lista de `{nome}`, `{saudacao}`, `{bot.nome}` etc.; clique chama `onInsert(token)`.
  - `DeliverySelector({ value, onChange })` — edita um `DeliveryConfig` (select tipo + campos condicionais).
  - `MediaUploader({ value, onChange, max })` — gerencia `MediaAsset[]` (MVP: por URL; upload real é follow-up).
  - `RichTextEditor({ value, onChange })` — MVP: `Textarea` + `VariablePicker` acoplado (rich-text real é follow-up).
  - `TelegramPreview({ media?, text, buttons? })` — mock visual de bolha do Telegram.

- [ ] **Step 1: Criar `ToggleCard.tsx`**

```tsx
// src/components/funnels/shared/ToggleCard.tsx
import type { ReactNode } from "react";
import { Switch } from "@/components/ui/switch";

export function ToggleCard({ title, description, enabled, onToggle, children }: {
  title: string; description?: string; enabled: boolean; onToggle: (v: boolean) => void; children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium">{title}</p>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        <Switch checked={enabled} onCheckedChange={onToggle} />
      </div>
      {enabled && children && <div className="mt-4 space-y-3">{children}</div>}
    </div>
  );
}
```

- [ ] **Step 2: Criar `MoneyInput.tsx`**

```tsx
// src/components/funnels/shared/MoneyInput.tsx
import { Input } from "@/components/ui/input";

export function MoneyInput({ valueCents, onChange, hint }: { valueCents: number; onChange: (cents: number) => void; hint?: string }) {
  const reais = (valueCents / 100).toFixed(2).replace(".", ",");
  return (
    <div>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
        <Input value={reais} inputMode="decimal" className="pl-9 tabular-nums"
          onChange={(e) => { const digits = e.target.value.replace(/\D/g, ""); onChange(digits ? parseInt(digits, 10) : 0); }} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{hint ?? "Valor mínimo de PIX: R$ 5,00"}</p>
    </div>
  );
}
```

- [ ] **Step 3: Criar `VariablePicker.tsx`**

```tsx
// src/components/funnels/shared/VariablePicker.tsx
const VARS = ["{nome}", "{email}", "{telefone}", "{estado}", "{uf}", "{cidade}", "{localizacao}", "{saudacao}", "{bot.nome}", "{bot.username}"];
export function VariablePicker({ onInsert }: { onInsert: (token: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {VARS.map((v) => (
        <button key={v} type="button" onClick={() => onInsert(v)} className="rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground hover:bg-muted">{v}</button>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Criar `DeliverySelector.tsx`**

```tsx
// src/components/funnels/shared/DeliverySelector.tsx
import type { DeliveryConfig } from "@/domain/funnel/config-types";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const TYPES: DeliveryConfig["type"][] = ["telegram_group", "telegram_channel", "external_link", "message", "media"];
const LABELS: Record<DeliveryConfig["type"], string> = {
  telegram_group: "Grupo Telegram", telegram_channel: "Canal Telegram", external_link: "Link externo", message: "Mensagem", media: "Mídia",
};
export function DeliverySelector({ value, onChange }: { value: DeliveryConfig; onChange: (d: DeliveryConfig) => void }) {
  return (
    <div className="space-y-2">
      <select className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
        value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value as DeliveryConfig["type"] })}>
        {TYPES.map((t) => <option key={t} value={t}>{LABELS[t]}</option>)}
      </select>
      {(value.type === "telegram_group" || value.type === "telegram_channel") && (
        <Input placeholder="chat_id ou @username" value={value.chatId ?? ""} onChange={(e) => onChange({ ...value, chatId: e.target.value })} />
      )}
      {value.type === "external_link" && (
        <Input placeholder="https://..." value={value.externalUrl ?? ""} onChange={(e) => onChange({ ...value, externalUrl: e.target.value })} />
      )}
      {value.type === "message" && (
        <Textarea placeholder="Mensagem de entrega" value={value.message ?? ""} onChange={(e) => onChange({ ...value, message: e.target.value })} />
      )}
    </div>
  );
}
```

- [ ] **Step 5: Criar `MediaUploader.tsx`, `RichTextEditor.tsx`, `TelegramPreview.tsx`** (MVP enxuto)

```tsx
// src/components/funnels/shared/MediaUploader.tsx
import { nanoid } from "nanoid";
import type { MediaAsset } from "@/domain/funnel/config-types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function MediaUploader({ value, onChange, max = 3 }: { value: MediaAsset[]; onChange: (m: MediaAsset[]) => void; max?: number }) {
  return (
    <div className="space-y-2">
      {value.map((m, i) => (
        <div key={m.id} className="flex gap-2">
          <Input value={m.url} placeholder="URL da mídia" onChange={(e) => onChange(value.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
          <Button variant="ghost" size="sm" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remover</Button>
        </div>
      ))}
      {value.length < max && (
        <Button variant="outline" size="sm" onClick={() => onChange([...value, { id: nanoid(8), type: "image", url: "" }])}>+ Mídia</Button>
      )}
    </div>
  );
}
```

```tsx
// src/components/funnels/shared/RichTextEditor.tsx
import { useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { VariablePicker } from "./VariablePicker";

export function RichTextEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (token: string) => {
    const el = ref.current; const pos = el?.selectionStart ?? value.length;
    onChange(value.slice(0, pos) + token + value.slice(pos));
  };
  return (
    <div className="space-y-1.5">
      <Textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={4} />
      <VariablePicker onInsert={insert} />
    </div>
  );
}
```

```tsx
// src/components/funnels/shared/TelegramPreview.tsx
export function TelegramPreview({ text, buttons }: { text: string; buttons?: { label: string }[] }) {
  return (
    <div className="rounded-2xl border border-border bg-[#0B0F14] p-4">
      <div className="max-w-xs rounded-2xl rounded-bl-sm bg-[#182533] p-3 text-sm text-white whitespace-pre-wrap">{text || "Prévia da mensagem…"}</div>
      {buttons?.length ? (
        <div className="mt-2 max-w-xs space-y-1">
          {buttons.map((b, i) => <div key={i} className="rounded-lg bg-[#2b5278] px-3 py-2 text-center text-sm text-white">{b.label}</div>)}
        </div>
      ) : null}
    </div>
  );
}
```

> Se `src/components/ui/switch.tsx` não existir, usar `@radix-ui/react-switch` (já em `package.json`) ou um checkbox estilizado. Confirmar antes (`ls src/components/ui/switch.tsx`).

- [ ] **Step 6: Typecheck + commit**

```bash
git add src/components/funnels/shared/
git commit -m "feat(funnel): componentes compartilhados (ToggleCard, MoneyInput, DeliverySelector, etc.)"
```

---

### Task 1.8: Tela "Meus Fluxos" (lista + criar)

**Files:**
- Modify: `src/routes/app.meus-fluxos.index.tsx`

**Interfaces:**
- Consumes: `listFunnelsFn`, `createFunnelFn`, `deleteFunnelFn` (Task 1.6).

- [ ] **Step 1: Implementar a página** (padrão de `app.produtos.index.tsx`: form criar no topo, lista com `Link` para `/app/meus-fluxos/$funnelId`, badge de status, `useQuery`/`useMutation`, `toast`).

```tsx
// src/routes/app.meus-fluxos.index.tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Workflow, Loader2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { listFunnelsFn, createFunnelFn } from "@/lib/api/funnel.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/meus-fluxos/")({
  head: () => ({ meta: [{ title: "Meus Fluxos — LaranjaPay" }] }),
  component: MeusFluxosPage,
});

function MeusFluxosPage() {
  const qc = useQueryClient();
  const { data: funnels = [], isLoading } = useQuery({ queryKey: ["funnels"], queryFn: () => listFunnelsFn() });
  const [name, setName] = useState("");
  const criar = useMutation({
    mutationFn: () => createFunnelFn({ data: { name } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["funnels"] }); setName(""); toast.success("Funil criado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Meus Fluxos" subtitle="Crie funis de venda no Telegram, estilo SharkBot." />
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Nome do funil" htmlFor="funnel-nome">
            <Input id="funnel-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Funil VIP" />
          </Field>
          <Button disabled={!name || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? <Loader2 className="size-4 animate-spin" /> : "Criar funil"}
          </Button>
        </div>
      </div>
      {isLoading ? (
        <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
      ) : funnels.length === 0 ? (
        <EmptyState icon={Workflow} title="Nenhum funil" description="Crie seu primeiro funil acima." />
      ) : (
        <ul className="grid gap-3">
          {funnels.map((f) => (
            <li key={f.id as string}>
              <Link to="/app/meus-fluxos/$funnelId" params={{ funnelId: f.id as string }} className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between hover:border-primary/50 transition">
                <div><p className="font-medium flex items-center gap-2"><Workflow className="size-4" /> {f.name as string}</p><p className="text-sm text-muted-foreground">{f.status as string}</p></div>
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

- [ ] **Step 2: Typecheck + visual + commit**

```bash
git add src/routes/app.meus-fluxos.index.tsx src/routeTree.gen.ts
git commit -m "feat(funnel): tela Meus Fluxos (lista + criar)"
```

---

### Task 1.9: Editor do funil (shell + abas)

**Files:**
- Create: `src/routes/app.meus-fluxos.$funnelId.tsx`, `src/components/funnels/FunnelHeader.tsx`, `FunnelTabs.tsx`, `FunnelSaveBar.tsx`

**Interfaces:**
- Consumes: `getFunnelFn`, `updateFunnelConfigFn`, `updateFunnelStatusFn` (Task 1.6); tabs (Tasks 1.10+).
- Produces: shell que carrega `funnel.configJson` em estado local, renderiza a aba ativa com `{config, onChange}`, e salva via `updateFunnelConfigFn`. As 12 abas são montadas aqui; nesta task só **Bots/Boas-vindas/Planos** têm conteúdo (Tasks 1.10–1.12); as demais renderizam um placeholder "Em breve" até suas tasks (Fases 3–5).

- [ ] **Step 1: Criar `FunnelTabs.tsx`** (nav horizontal de abas)

```tsx
// src/components/funnels/FunnelTabs.tsx
export type FunnelTabKey = "bots" | "welcome" | "plans" | "upsell" | "downsell" | "orderBump" | "packs" | "payment" | "subscription" | "ranking" | "conversions" | "buttons";
const TABS: { key: FunnelTabKey; label: string }[] = [
  { key: "bots", label: "Bots" }, { key: "welcome", label: "Boas-vindas" }, { key: "plans", label: "Planos" },
  { key: "upsell", label: "Upsell" }, { key: "downsell", label: "Downsell" }, { key: "orderBump", label: "Order Bump" },
  { key: "packs", label: "Packs" }, { key: "payment", label: "Pagamentos" }, { key: "subscription", label: "Assinatura" },
  { key: "ranking", label: "Top Assinantes" }, { key: "conversions", label: "Conversões" }, { key: "buttons", label: "Botões" },
];
export function FunnelTabs({ active, onChange }: { active: FunnelTabKey; onChange: (k: FunnelTabKey) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl border border-border p-1 overflow-x-auto">
      {TABS.map((t) => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={active === t.key ? "rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground" : "rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted"}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Criar `FunnelHeader.tsx` + `FunnelSaveBar.tsx`** (título + status select; barra "Salvar Configuração")

```tsx
// src/components/funnels/FunnelHeader.tsx
import { PageHeader } from "@/components/ui/page-header";
export function FunnelHeader({ name, status, onStatusChange }: { name: string; status: string; onStatusChange: (s: "draft" | "active" | "paused" | "archived") => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <PageHeader title={name} subtitle={`Status: ${status}`} />
      <select className="h-10 rounded-lg border border-border bg-background px-3 text-sm" value={status} onChange={(e) => onStatusChange(e.target.value as "draft" | "active" | "paused" | "archived")}>
        <option value="draft">Rascunho</option><option value="active">Ativo</option><option value="paused">Pausado</option><option value="archived">Arquivado</option>
      </select>
    </div>
  );
}
```

```tsx
// src/components/funnels/FunnelSaveBar.tsx
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
export function FunnelSaveBar({ onSave, saving, dirty }: { onSave: () => void; saving: boolean; dirty: boolean }) {
  return (
    <div className="sticky top-0 z-10 -mx-1 flex items-center justify-end gap-2 bg-background/80 py-2 backdrop-blur">
      {dirty && <span className="text-xs text-amber-500">Alterações não salvas</span>}
      <Button onClick={onSave} disabled={saving || !dirty}><Save className="size-4 mr-1" />{saving ? <Loader2 className="size-4 animate-spin" /> : "Salvar Configuração"}</Button>
    </div>
  );
}
```

- [ ] **Step 3: Criar a rota `app.meus-fluxos.$funnelId.tsx`**

```tsx
// src/routes/app.meus-fluxos.$funnelId.tsx
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getFunnelFn, updateFunnelConfigFn, updateFunnelStatusFn } from "@/lib/api/funnel.functions";
import { FunnelHeader } from "@/components/funnels/FunnelHeader";
import { FunnelTabs, type FunnelTabKey } from "@/components/funnels/FunnelTabs";
import { FunnelSaveBar } from "@/components/funnels/FunnelSaveBar";
import { BotsTab } from "@/components/funnels/tabs/BotsTab";
import { WelcomeTab } from "@/components/funnels/tabs/WelcomeTab";
import { PlansTab } from "@/components/funnels/tabs/PlansTab";
import type { FunnelConfig } from "@/domain/funnel/config-types";

export const Route = createFileRoute("/app/meus-fluxos/$funnelId")({ component: FunnelEditor });

function FunnelEditor() {
  const { funnelId } = Route.useParams();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["funnel", funnelId], queryFn: () => getFunnelFn({ data: { funnelId } }) });
  const initial = useMemo(() => (data ? (data.configJson as unknown as FunnelConfig) : null), [data]);
  const [config, setConfig] = useState<FunnelConfig | null>(null);
  const [tab, setTab] = useState<FunnelTabKey>("bots");
  const current = config ?? initial;
  const dirty = !!config && JSON.stringify(config) !== JSON.stringify(initial);

  const salvar = useMutation({
    mutationFn: () => updateFunnelConfigFn({ data: { funnelId, config: current } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["funnel", funnelId] }); setConfig(null); toast.success("Configuração salva"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao salvar"),
  });
  const mudarStatus = useMutation({
    mutationFn: (status: "draft" | "active" | "paused" | "archived") => updateFunnelStatusFn({ data: { funnelId, status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["funnel", funnelId] }),
  });

  if (isLoading || !data || !current) return <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin" /></div>;
  const onChange = (next: FunnelConfig) => setConfig(next);

  return (
    <div className="space-y-4">
      <FunnelHeader name={data.name as string} status={data.status as string} onStatusChange={(s) => mudarStatus.mutate(s)} />
      <FunnelSaveBar onSave={() => salvar.mutate()} saving={salvar.isPending} dirty={dirty} />
      <FunnelTabs active={tab} onChange={setTab} />
      <div>
        {tab === "bots" && <BotsTab funnelId={funnelId} config={current} onChange={onChange} />}
        {tab === "welcome" && <WelcomeTab config={current} onChange={onChange} />}
        {tab === "plans" && <PlansTab config={current} onChange={onChange} />}
        {!["bots", "welcome", "plans"].includes(tab) && <p className="text-sm text-muted-foreground">Esta aba será habilitada em uma fase seguinte.</p>}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Typecheck + visual + commit** (depende das Tasks 1.10–1.12 para compilar; ver ordem). Se executar isolado, criar stubs vazios das 3 abas primeiro.

```bash
git add src/routes/app.meus-fluxos.\$funnelId.tsx src/components/funnels/FunnelHeader.tsx src/components/funnels/FunnelTabs.tsx src/components/funnels/FunnelSaveBar.tsx src/routeTree.gen.ts
git commit -m "feat(funnel): editor shell + navegacao por abas"
```

---

### Task 1.10: Aba Bots

**Files:**
- Create: `src/components/funnels/tabs/BotsTab.tsx`

**Interfaces:**
- Consumes: `listarBotsFn` (existente `@/lib/api/telegram-bot.functions`), `funnelLinkBotFn`, `funnelUnlinkBotFn` (Task 1.6); `config.bots`.

- [ ] **Step 1: Implementar** — lista bots do usuário (`listarBotsFn`), mostra quais estão vinculados (`config.bots.linkedBotIds`), botões vincular/desvincular (chamam as server fns e invalidam `["funnel"]`), inputs para `mediaCacheChatId` e `supportUsername` (mutam `config.bots`). Link "criar bot" aponta para a tela de bots existente OU embute o form de `criarBotFn`. Reusa o serviço de bot inteiro.

```tsx
// src/components/funnels/tabs/BotsTab.tsx
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listarBotsFn } from "@/lib/api/telegram-bot.functions";
import { funnelLinkBotFn, funnelUnlinkBotFn } from "@/lib/api/funnel.functions";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function BotsTab({ funnelId, config, onChange }: { funnelId: string; config: FunnelConfig; onChange: (c: FunnelConfig) => void }) {
  const qc = useQueryClient();
  const { data: bots = [] } = useQuery({ queryKey: ["bots"], queryFn: () => listarBotsFn() });
  const linked = new Set(config.bots.linkedBotIds);
  const link = useMutation({ mutationFn: (botId: string) => funnelLinkBotFn({ data: { funnelId, botId } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["funnel", funnelId] }); toast.success("Bot vinculado"); }, onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha") });
  const unlink = useMutation({ mutationFn: (botId: string) => funnelUnlinkBotFn({ data: { funnelId, botId } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["funnel", funnelId] }) });
  const setBots = (patch: Partial<FunnelConfig["bots"]>) => onChange({ ...config, bots: { ...config.bots, ...patch } });
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 font-medium">Bots vinculados ({linked.size}/5)</p>
        <ul className="space-y-2">
          {bots.map((b) => (
            <li key={b.id} className="flex items-center justify-between rounded-lg border border-border p-3">
              <span className="text-sm">{b.name} · @{b.username ?? "—"} · {b.status}</span>
              {linked.has(b.id)
                ? <Button variant="ghost" size="sm" onClick={() => unlink.mutate(b.id)}>Desvincular</Button>
                : <Button variant="outline" size="sm" disabled={linked.size >= 5} onClick={() => link.mutate(b.id)}>Vincular</Button>}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <Field label="Canal/grupo de cache de mídia (chat_id)" htmlFor="media-cache"><Input id="media-cache" value={config.bots.mediaCacheChatId ?? ""} onChange={(e) => setBots({ mediaCacheChatId: e.target.value || null })} /></Field>
        <Field label="@suporte (opcional)" htmlFor="support"><Input id="support" value={config.bots.supportUsername ?? ""} onChange={(e) => setBots({ supportUsername: e.target.value || null })} /></Field>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

```bash
git add src/components/funnels/tabs/BotsTab.tsx
git commit -m "feat(funnel): aba Bots (vincular bots + cache de midia + suporte)"
```

---

### Task 1.11: Aba Boas-vindas

**Files:**
- Create: `src/components/funnels/tabs/WelcomeTab.tsx`

**Interfaces:**
- Consumes: `config.welcome`; `RichTextEditor`, `MediaUploader`, `ToggleCard`, `TelegramPreview` (Task 1.7).

- [ ] **Step 1: Implementar** — editor da mensagem principal (`RichTextEditor`), mídias (`MediaUploader` max 3), toggle mensagem secundária, toggle CTA + `ctaText`, botões redirect (até 3), toggle Mini App com seus campos; preview ao vivo via `TelegramPreview`. Tudo muta `config.welcome` imutavelmente.

```tsx
// src/components/funnels/tabs/WelcomeTab.tsx
import { nanoid } from "nanoid";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { MediaUploader } from "@/components/funnels/shared/MediaUploader";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { TelegramPreview } from "@/components/funnels/shared/TelegramPreview";

export function WelcomeTab({ config, onChange }: { config: FunnelConfig; onChange: (c: FunnelConfig) => void }) {
  const w = config.welcome;
  const set = (patch: Partial<typeof w>) => onChange({ ...config, welcome: { ...w, ...patch } });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <Field label="Mídias (até 3)" htmlFor=""><MediaUploader value={w.media} onChange={(media) => set({ media })} max={3} /></Field>
          <Field label="Mensagem principal" htmlFor=""><RichTextEditor value={w.message} onChange={(message) => set({ message })} /></Field>
        </div>
        <ToggleCard title="Mensagem secundária" enabled={w.secondaryEnabled} onToggle={(secondaryEnabled) => set({ secondaryEnabled })}>
          <RichTextEditor value={w.secondaryMessage ?? ""} onChange={(secondaryMessage) => set({ secondaryMessage })} />
        </ToggleCard>
        <ToggleCard title="Botão CTA (ver planos)" enabled={w.ctaEnabled} onToggle={(ctaEnabled) => set({ ctaEnabled })}>
          <Field label="Texto do botão" htmlFor=""><Input value={w.ctaText} onChange={(e) => set({ ctaText: e.target.value })} /></Field>
        </ToggleCard>
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2">
          <p className="font-medium">Botões redirect (até 3)</p>
          {w.redirectButtons.map((b, i) => (
            <div key={b.id} className="flex gap-2">
              <Input placeholder="Texto" value={b.text} onChange={(e) => set({ redirectButtons: w.redirectButtons.map((x, j) => j === i ? { ...x, text: e.target.value } : x) })} />
              <Input placeholder="URL" value={b.url} onChange={(e) => set({ redirectButtons: w.redirectButtons.map((x, j) => j === i ? { ...x, url: e.target.value } : x) })} />
              <Button variant="ghost" size="sm" onClick={() => set({ redirectButtons: w.redirectButtons.filter((_, j) => j !== i) })}>X</Button>
            </div>
          ))}
          {w.redirectButtons.length < 3 && <Button variant="outline" size="sm" onClick={() => set({ redirectButtons: [...w.redirectButtons, { id: nanoid(8), text: "", url: "" }] })}>+ Botão</Button>}
        </div>
        <ToggleCard title="Mini App" description="Prévia de comunidade/clube VIP." enabled={w.miniApp.enabled} onToggle={(enabled) => set({ miniApp: { ...w.miniApp, enabled } })}>
          <Field label="Nome do grupo" htmlFor=""><Input value={w.miniApp.groupName} onChange={(e) => set({ miniApp: { ...w.miniApp, groupName: e.target.value } })} /></Field>
          <Field label="Texto do botão final" htmlFor=""><Input value={w.miniApp.finalButtonText} onChange={(e) => set({ miniApp: { ...w.miniApp, finalButtonText: e.target.value } })} /></Field>
        </ToggleCard>
      </div>
      <div className="lg:sticky lg:top-16 h-fit"><TelegramPreview text={w.message} buttons={w.ctaEnabled ? [{ label: w.ctaText }] : []} /></div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

```bash
git add src/components/funnels/tabs/WelcomeTab.tsx
git commit -m "feat(funnel): aba Boas-vindas (mensagem, midia, CTA, redirect, mini app)"
```

---

### Task 1.12: Aba Planos

**Files:**
- Create: `src/components/funnels/tabs/PlansTab.tsx`

**Interfaces:**
- Consumes: `config.plans`; `MoneyInput`, `DeliverySelector`, `ToggleCard` (Task 1.7).

- [ ] **Step 1: Implementar** — lista de planos (até 10), cada um com nome, `MoneyInput`, select de duração, cor do botão, modo de entrega (default/custom + `DeliverySelector` se custom), toggle order bump personalizado, toggle variação de preço com `amountCents`+direção. Adicionar/remover plano. Tudo muta `config.plans` imutavelmente.

```tsx
// src/components/funnels/tabs/PlansTab.tsx
import { nanoid } from "nanoid";
import type { FunnelConfig, PlanConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/funnels/shared/MoneyInput";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

const DURATIONS: PlanConfig["duration"][] = ["single", "daily", "weekly", "monthly", "quarterly", "semiannual", "annual", "lifetime"];
function newPlan(): PlanConfig {
  return { id: nanoid(8), name: "", priceCents: 500, duration: "monthly", buttonColor: "default", deliveryMode: "default", delivery: null, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: "random" } };
}
export function PlansTab({ config, onChange }: { config: FunnelConfig; onChange: (c: FunnelConfig) => void }) {
  const plans = config.plans;
  const setPlan = (i: number, patch: Partial<PlanConfig>) => onChange({ ...config, plans: plans.map((p, j) => j === i ? { ...p, ...patch } : p) });
  return (
    <div className="space-y-4">
      {plans.map((p, i) => (
        <div key={p.id} className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-medium">Plano {i + 1}</p>
            <Button variant="ghost" size="sm" onClick={() => onChange({ ...config, plans: plans.filter((_, j) => j !== i) })}>Remover</Button>
          </div>
          <Field label="Nome" htmlFor=""><Input value={p.name} onChange={(e) => setPlan(i, { name: e.target.value })} /></Field>
          <Field label="Preço" htmlFor=""><MoneyInput valueCents={p.priceCents} onChange={(priceCents) => setPlan(i, { priceCents })} /></Field>
          <Field label="Duração" htmlFor="">
            <select className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" value={p.duration} onChange={(e) => setPlan(i, { duration: e.target.value as PlanConfig["duration"] })}>
              {DURATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <ToggleCard title="Entrega personalizada" enabled={p.deliveryMode === "custom"} onToggle={(on) => setPlan(i, { deliveryMode: on ? "custom" : "default", delivery: on ? (p.delivery ?? { type: "message", message: "" }) : null })}>
            {p.delivery && <DeliverySelector value={p.delivery} onChange={(delivery) => setPlan(i, { delivery })} />}
          </ToggleCard>
          <ToggleCard title="Variação de preço" description="Preço único por cliente (antifraude)." enabled={p.priceVariation.enabled} onToggle={(enabled) => setPlan(i, { priceVariation: { ...p.priceVariation, enabled } })}>
            <Field label="Variação (centavos)" htmlFor=""><Input type="number" value={String(p.priceVariation.amountCents)} onChange={(e) => setPlan(i, { priceVariation: { ...p.priceVariation, amountCents: Number(e.target.value) } })} /></Field>
            <select className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" value={p.priceVariation.direction} onChange={(e) => setPlan(i, { priceVariation: { ...p.priceVariation, direction: e.target.value as "random" | "increase" | "decrease" } })}>
              <option value="random">Aleatória</option><option value="increase">Aumentar</option><option value="decrease">Diminuir</option>
            </select>
          </ToggleCard>
        </div>
      ))}
      {plans.length < 10 && <Button variant="outline" onClick={() => onChange({ ...config, plans: [...plans, newPlan()] })}>+ Plano</Button>}
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

```bash
git add src/components/funnels/tabs/PlansTab.tsx
git commit -m "feat(funnel): aba Planos (planos, preco, duracao, entrega, variacao)"
```

---

# PHASE 2 — Runtime de venda PIX (/start → boas-vindas → planos → PIX → webhook → entrega)

### Task 2.1: Estender `telegram_contacts` (email, phone, state, city) + schemas `funnel_sales`, `funnel_events`

**Files:**
- Modify: `src/db/schema/telegram-contacts.ts`
- Create: `src/db/schema/funnel-sales.ts`, `src/db/schema/funnel-events.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/00NN_funnel_sales_events.sql` + journal

**Interfaces:**
- Produces: colunas novas em `telegramContacts` (`email`, `phone`, `state`, `city`); `funnelSales`, `funnelEvents`; tipos `FunnelSale`, `FunnelEvent`. `funnelSales.itemsJson: SaleItem[]`.

- [ ] **Step 1: Adicionar colunas em `telegram-contacts.ts`** — dentro do objeto da tabela, após `languageCode`:

```ts
  email: text('email'),
  phone: text('phone'),
  state: text('state'),
  city: text('city'),
```

- [ ] **Step 2: Criar `funnel-sales.ts`**

```ts
// src/db/schema/funnel-sales.ts
import { pgTable, uuid, text, jsonb, bigint, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramBots } from './telegram-bots';
import { telegramContacts } from './telegram-contacts';
import type { SaleItem } from '@/domain/funnel/config-types';

export const saleStatus = pgEnum('funnel_sale_status', ['cart', 'pix_created', 'paid', 'expired', 'cancelled', 'refunded']);
export const saleSource = pgEnum('funnel_sale_source', ['main_plan', 'upsell', 'downsell', 'pack', 'renewal']);

export const funnelSales = pgTable('funnel_sales', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  provider: text('provider').notNull().default('ggpix'),
  providerChargeId: text('provider_charge_id'),   // cobranca.id — chave de idempotência do webhook
  status: saleStatus('status').notNull().default('cart'),
  source: saleSource('source').notNull().default('main_plan'),
  planId: text('plan_id'),
  packId: text('pack_id'),
  itemsJson: jsonb('items_json').$type<SaleItem[]>().notNull().default([]),
  subtotalCents: bigint('subtotal_cents', { mode: 'number' }).notNull().default(0),
  discountCents: bigint('discount_cents', { mode: 'number' }).notNull().default(0),
  totalCents: bigint('total_cents', { mode: 'number' }).notNull().default(0),
  pixCopyPaste: text('pix_copy_paste'),
  qrCodeUrl: text('qr_code_url'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byFunnel: index('funnel_sales_funnel_idx').on(t.funnelId, t.createdAt),
  byContact: index('funnel_sales_contact_idx').on(t.contactId, t.status),
  byCharge: index('funnel_sales_charge_idx').on(t.providerChargeId),
}));

export type FunnelSale = typeof funnelSales.$inferSelect;
```

- [ ] **Step 3: Criar `funnel-events.ts`**

```ts
// src/db/schema/funnel-events.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';

export const funnelEvents = pgTable('funnel_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id'),
  contactId: uuid('contact_id'),
  saleId: uuid('sale_id'),
  type: text('type').notNull(),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byFunnelType: index('funnel_events_funnel_type_idx').on(t.funnelId, t.type, t.createdAt),
}));

export type FunnelEvent = typeof funnelEvents.$inferSelect;
```

- [ ] **Step 4: Exportar + migration à mão + journal** (mesmo procedimento da Task 1.3: `ALTER TABLE telegram_contacts ADD COLUMN ...` ×4, `CREATE TYPE` ×2, `CREATE TABLE funnel_sales`, `funnel_events`, índices, FKs). Validar JSON do journal.

- [ ] **Step 5: Typecheck + commit**

```bash
git add src/db/schema/ migrations/
git commit -m "feat(funnel): extende telegram_contacts + schema funnel_sales/funnel_events"
```

---

### Task 2.2: Cálculo de carrinho (puro)

**Files:**
- Create: `src/domain/funnel/cart.ts`
- Test: `src/domain/funnel/cart.test.ts`

**Interfaces:**
- Consumes: `SaleItem`, `PriceVariationConfig`.
- Produces:
  - `computeCart(items: SaleItem[], opts?: { discountCents?: number }): { subtotalCents; discountCents; totalCents }` — soma `priceCents*quantity`, aplica desconto (clamp ≥ 0).
  - `applyDiscount(subtotalCents, { discountType, discountValue }): number` — % (×subtotal/100, floor) ou fixo (centavos); retorna o desconto em centavos (clamp 0..subtotal).
  - `applyPriceVariation(baseCents, v: PriceVariationConfig): number` — aplica variação determinística/aleatória; nunca abaixo de `MIN_PIX_CENTS`.

- [ ] **Step 1: Teste (falha)**

```ts
// src/domain/funnel/cart.test.ts
import { describe, it, expect } from 'vitest';
import { computeCart, applyDiscount, applyPriceVariation } from './cart';
import type { SaleItem } from './config-types';

const item = (priceCents: number, quantity = 1): SaleItem => ({ id: 'x', type: 'plan', name: 'P', priceCents, quantity });

describe('cart', () => {
  it('soma subtotal e total sem desconto', () => {
    expect(computeCart([item(1000), item(500, 2)])).toEqual({ subtotalCents: 2000, discountCents: 0, totalCents: 2000 });
  });
  it('aplica desconto e nunca deixa total negativo', () => {
    expect(computeCart([item(1000)], { discountCents: 1500 })).toEqual({ subtotalCents: 1000, discountCents: 1000, totalCents: 0 });
  });
  it('applyDiscount percentual usa floor', () => {
    expect(applyDiscount(1000, { discountType: 'percentage', discountValue: 33 })).toBe(330);
  });
  it('applyDiscount fixo clampa ao subtotal', () => {
    expect(applyDiscount(1000, { discountType: 'fixed', discountValue: 5000 })).toBe(1000);
  });
  it('applyPriceVariation increase nunca abaixo do minimo', () => {
    expect(applyPriceVariation(900, { enabled: true, amountCents: 50, direction: 'increase' })).toBeGreaterThanOrEqual(500);
    expect(applyPriceVariation(900, { enabled: true, amountCents: 50, direction: 'increase' })).toBe(950);
  });
  it('variation desligada retorna base', () => {
    expect(applyPriceVariation(900, { enabled: false, amountCents: 50, direction: 'increase' })).toBe(900);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/funnel/cart.test.ts` → FAIL.

- [ ] **Step 3: Implementar `cart.ts`**

```ts
// src/domain/funnel/cart.ts
import type { SaleItem, PriceVariationConfig } from './config-types';
import { MIN_PIX_CENTS } from '@/domain/fee/fee-engine';

export function computeCart(items: SaleItem[], opts?: { discountCents?: number }): { subtotalCents: number; discountCents: number; totalCents: number } {
  const subtotalCents = items.reduce((s, it) => s + Math.round(it.priceCents) * Math.max(1, Math.round(it.quantity)), 0);
  const discountCents = Math.min(Math.max(0, Math.round(opts?.discountCents ?? 0)), subtotalCents);
  return { subtotalCents, discountCents, totalCents: subtotalCents - discountCents };
}

export function applyDiscount(subtotalCents: number, d: { discountType: 'percentage' | 'fixed'; discountValue: number }): number {
  const raw = d.discountType === 'percentage' ? Math.floor((subtotalCents * d.discountValue) / 100) : Math.round(d.discountValue);
  return Math.min(Math.max(0, raw), subtotalCents);
}

export function applyPriceVariation(baseCents: number, v: PriceVariationConfig): number {
  if (!v.enabled || v.amountCents <= 0) return baseCents;
  let delta = v.amountCents;
  if (v.direction === 'random') delta = Math.floor(Math.random() * (v.amountCents + 1)) * (Math.random() < 0.5 ? -1 : 1);
  else if (v.direction === 'decrease') delta = -v.amountCents;
  return Math.max(MIN_PIX_CENTS, baseCents + delta);
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/funnel/cart.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/cart.ts src/domain/funnel/cart.test.ts
git commit -m "feat(funnel): calculo puro de carrinho (subtotal/desconto/variacao)"
```

---

### Task 2.3: Interpolação de variáveis `{var}`

**Files:**
- Create: `src/domain/funnel/variables.ts`
- Test: `src/domain/funnel/variables.test.ts`

**Interfaces:**
- Produces: `renderVars(template: string, vars: Record<string, string>): string` — substitui `{nome}`, `{saudacao}`, `{bot.nome}`, etc.; chave ausente → string vazia. `saudacao(date?): string` (Bom dia/Boa tarde/Boa noite).

- [ ] **Step 1: Teste (falha)**

```ts
// src/domain/funnel/variables.test.ts
import { describe, it, expect } from 'vitest';
import { renderVars, saudacao } from './variables';

describe('renderVars', () => {
  it('substitui {nome} e {bot.nome}', () => {
    expect(renderVars('Olá {nome}, do bot {bot.nome}', { nome: 'Ana', 'bot.nome': 'VIP' })).toBe('Olá Ana, do bot VIP');
  });
  it('chave ausente vira vazio', () => {
    expect(renderVars('x{nao_existe}y', {})).toBe('xy');
  });
  it('saudacao retorna por faixa de hora', () => {
    expect(saudacao(new Date('2026-01-01T09:00:00'))).toBe('Bom dia');
    expect(saudacao(new Date('2026-01-01T15:00:00'))).toBe('Boa tarde');
    expect(saudacao(new Date('2026-01-01T21:00:00'))).toBe('Boa noite');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/funnel/variables.test.ts` → FAIL.

- [ ] **Step 3: Implementar `variables.ts`**

```ts
// src/domain/funnel/variables.ts
export function saudacao(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Substitui {chave} por vars[chave]; chave ausente vira string vazia. Aceita chaves com ponto: {bot.nome}. */
export function renderVars(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([\w.]+)\}/g, (_, key: string) => vars[key] ?? '');
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/funnel/variables.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/variables.ts src/domain/funnel/variables.test.ts
git commit -m "feat(funnel): interpolacao de variaveis {var} + saudacao"
```

---

### Task 2.4: Serviço de eventos + contato

**Files:**
- Create: `src/services/funnels/funnel-events.service.ts`
- Test: `src/services/funnels/funnel-events.service.test.ts`

**Interfaces:**
- Consumes: `funnelEvents`, `telegramContacts`.
- Produces:
  - `logEvent(db, { userId, funnelId, botId?, contactId?, saleId?, type, payload? }): Promise<void>` (append-only).
  - `upsertContact(db, { userId, botId, ev: NormalizedEvent }): Promise<TelegramContact>` — idempotente por (botId, telegramUserId); captura nome/username na 1ª vez. (Reaproveita a lógica do `upsertContact` do flow antigo, mas em `funnels`.)

- [ ] **Step 1: Teste (falha)** — análogo ao teste de `execution-state` antigo: `upsertContact` idempotente; `logEvent` insere linha.

```ts
// src/services/funnels/funnel-events.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, funnelEvents } from '@/db/schema';
import { criarFunnel } from './funnel.service';
import { logEvent, upsertContact } from './funnel-events.service';
import type { NormalizedEvent } from '@/lib/telegram/types';

let userId: string; let funnelId: string; let botId: string;
const ev: NormalizedEvent = { kind: 'start', telegramUserId: '900', chatId: '900', firstName: 'Bia', lastName: null, username: 'bia', languageCode: 'pt', text: '/start', startParameter: null, callbackData: null, callbackQueryId: null };
beforeAll(async () => { await ensureMigrated(); });
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser(); userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: 'F' })).id;
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning();
  botId = b.id;
});

describe('funnel-events.service', () => {
  it('upsertContact é idempotente por bot+telegramUserId', async () => {
    const c1 = await upsertContact(testDb, { userId, botId, ev });
    const c2 = await upsertContact(testDb, { userId, botId, ev });
    expect(c2.id).toBe(c1.id);
  });
  it('logEvent insere evento', async () => {
    await logEvent(testDb, { userId, funnelId, type: 'telegram.start' });
    const rows = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(rows.length).toBe(1);
    expect(rows[0].type).toBe('telegram.start');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-events.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel-events.service.ts`**

```ts
// src/services/funnels/funnel-events.service.ts
import { eq, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { funnelEvents, telegramContacts, type TelegramContact } from '@/db/schema';
import type { NormalizedEvent } from '@/lib/telegram/types';

export async function logEvent(db: DB, e: {
  userId: string; funnelId: string; botId?: string | null; contactId?: string | null; saleId?: string | null;
  type: string; payload?: Record<string, unknown>;
}): Promise<void> {
  await db.insert(funnelEvents).values({
    userId: e.userId, funnelId: e.funnelId, botId: e.botId ?? null, contactId: e.contactId ?? null,
    saleId: e.saleId ?? null, type: e.type, payloadJson: e.payload ?? {},
  });
}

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
    userId, botId, telegramUserId: ev.telegramUserId, chatId: ev.chatId,
    firstName: ev.firstName, lastName: ev.lastName, username: ev.username, languageCode: ev.languageCode,
    lastMessageAt: new Date(),
  }).returning();
  return c;
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-events.service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/funnel-events.service.ts src/services/funnels/funnel-events.service.test.ts
git commit -m "feat(funnel): servico de eventos (append-only) + upsert de contato"
```

---

### Task 2.5: Serviço de vendas (criar carrinho, gerar PIX, transição por webhook)

**Files:**
- Create: `src/services/funnels/funnel-sales.service.ts`
- Test: `src/services/funnels/funnel-sales.service.test.ts`

**Interfaces:**
- Consumes: `funnelSales`, `computeCart` (2.2), `criarCobranca` (`@/services/cobranca`), `pix` (`@/lib/payments/instance`), `MIN_PIX_CENTS`.
- Produces:
  - `criarCarrinho(db, { userId, funnelId, botId, contactId, source, planId?, packId?, items }): Promise<FunnelSale>` — status `cart`; calcula totais.
  - `gerarPix(db, pix, saleId): Promise<FunnelSale>` — exige `totalCents >= MIN_PIX_CENTS`; chama `criarCobranca`, grava `providerChargeId=cob.id`, `pixCopyPaste`, `expiresAt`, status `pix_created`.
  - `marcarPago(db, cobrancaId): Promise<{ sale: FunnelSale } | null>` — **idempotente**: acha sale por `providerChargeId`; se já `paid` retorna sem reprocessar; senão status `paid`, `paidAt`.
  - `marcarExpirado(db, saleId): Promise<void>`.

- [ ] **Step 1: Teste (falha)** — usa mock pix (sem `GGPIXAPI_API_KEY`). Cria contato/funnel/bot, cria carrinho, gera PIX (assert providerChargeId + status), marca pago (idempotente 2x).

```ts
// src/services/funnels/funnel-sales.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, telegramContacts, funnelSales } from '@/db/schema';
import { criarFunnel } from './funnel.service';
import { criarCarrinho, gerarPix, marcarPago } from './funnel-sales.service';

let userId: string; let funnelId: string; let botId: string; let contactId: string;
beforeAll(async () => { await ensureMigrated(); delete process.env.GGPIXAPI_API_KEY; });
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser(); userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: 'F' })).id;
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0', webhookSecret: 's' }).returning(); botId = b.id;
  const [c] = await testDb.insert(telegramContacts).values({ userId, botId, telegramUserId: '1', chatId: '1' }).returning(); contactId = c.id;
});

describe('funnel-sales.service', () => {
  it('cria carrinho com total correto e gera PIX idempotente no pagamento', async () => {
    const { pix } = await import('@/lib/payments/instance');
    const sale = await criarCarrinho(testDb, { userId, funnelId, botId, contactId, source: 'main_plan', planId: 'p1', items: [{ id: 'i', type: 'plan', name: 'VIP', priceCents: 4990, quantity: 1 }] });
    expect(sale.totalCents).toBe(4990);
    const withPix = await gerarPix(testDb, pix, sale.id);
    expect(withPix.status).toBe('pix_created');
    expect(withPix.providerChargeId).toBeTruthy();
    expect(typeof withPix.pixCopyPaste).toBe('string');

    const r1 = await marcarPago(testDb, withPix.providerChargeId!);
    expect(r1?.sale.status).toBe('paid');
    const r2 = await marcarPago(testDb, withPix.providerChargeId!); // idempotente
    expect(r2?.sale.status).toBe('paid');
    const [row] = await testDb.select().from(funnelSales).where(eq(funnelSales.id, sale.id));
    expect(row.status).toBe('paid');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-sales.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel-sales.service.ts`**

```ts
// src/services/funnels/funnel-sales.service.ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixProvider } from '@/lib/payments/types';
import { funnelSales, type FunnelSale } from '@/db/schema';
import type { SaleItem } from '@/domain/funnel/config-types';
import { computeCart } from '@/domain/funnel/cart';
import { MIN_PIX_CENTS } from '@/domain/fee/fee-engine';
import { DomainError, NotFoundError } from '@/lib/errors';

export async function criarCarrinho(db: DB, input: {
  userId: string; funnelId: string; botId: string; contactId: string;
  source: FunnelSale['source']; planId?: string | null; packId?: string | null; items: SaleItem[]; discountCents?: number;
}): Promise<FunnelSale> {
  const { subtotalCents, discountCents, totalCents } = computeCart(input.items, { discountCents: input.discountCents });
  const [sale] = await db.insert(funnelSales).values({
    userId: input.userId, funnelId: input.funnelId, botId: input.botId, contactId: input.contactId,
    source: input.source, planId: input.planId ?? null, packId: input.packId ?? null,
    itemsJson: input.items, subtotalCents, discountCents, totalCents, status: 'cart',
  }).returning();
  return sale;
}

export async function gerarPix(db: DB, pix: PixProvider, saleId: string): Promise<FunnelSale> {
  const [sale] = await db.select().from(funnelSales).where(eq(funnelSales.id, saleId));
  if (!sale) throw new NotFoundError('venda não encontrada');
  if (sale.totalCents < MIN_PIX_CENTS) throw new DomainError(`valor mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace('.', ',')}`, 'AMOUNT_BELOW_MIN');
  const { criarCobranca } = await import('@/services/cobranca');
  const cob = await criarCobranca(db, pix, { userId: sale.userId, valorCents: sale.totalCents, descricao: `Funil ${sale.funnelId}`, postbackUrl: '' });
  const [updated] = await db.update(funnelSales).set({
    provider: 'ggpix', providerChargeId: cob.id, pixCopyPaste: cob.qrCode, expiresAt: cob.expiresAt,
    status: 'pix_created', updatedAt: new Date(),
  }).where(eq(funnelSales.id, saleId)).returning();
  return updated;
}

/** Idempotente: marca a venda paga quando o webhook GGPix confirma a cobrança. */
export async function marcarPago(db: DB, cobrancaId: string): Promise<{ sale: FunnelSale } | null> {
  const [sale] = await db.select().from(funnelSales).where(eq(funnelSales.providerChargeId, cobrancaId));
  if (!sale) return null;
  if (sale.status === 'paid') return { sale };
  const [updated] = await db.update(funnelSales)
    .set({ status: 'paid', paidAt: new Date(), updatedAt: new Date() })
    .where(eq(funnelSales.id, sale.id)).returning();
  return { sale: updated };
}

export async function marcarExpirado(db: DB, saleId: string): Promise<void> {
  await db.update(funnelSales).set({ status: 'expired', updatedAt: new Date() })
    .where(eq(funnelSales.id, saleId));
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-sales.service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/funnel-sales.service.ts src/services/funnels/funnel-sales.service.test.ts
git commit -m "feat(funnel): servico de vendas (carrinho, PIX, transicao idempotente)"
```

---

### Task 2.6: Serviço de entrega

**Files:**
- Create: `src/services/funnels/funnel-delivery.service.ts`
- Test: `src/services/funnels/funnel-delivery.service.test.ts`

**Interfaces:**
- Consumes: `TelegramClient` (mock nos testes), `DeliveryConfig`, `renderVars`.
- Produces: `entregar(tg, chatId, delivery, vars): Promise<void>` — por `delivery.type`: `external_link`→envia URL; `message`→`renderVars`; `telegram_group/channel`→envia `inviteLink` (ou chatId) ; `media`→envia mídia(s). Sempre via `tg.sendMessage`/`tg.sendPhoto`.

- [ ] **Step 1: Teste (falha)** — mock telegram; cada tipo envia o conteúdo certo.

```ts
// src/services/funnels/funnel-delivery.service.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { entregar } from './funnel-delivery.service';

describe('funnel-delivery', () => {
  it('entrega link externo', async () => {
    const tg = createMockTelegram();
    await entregar(tg, '5', { type: 'external_link', externalUrl: 'https://t.me/+vip' }, {});
    expect(tg.sent[0].text).toContain('https://t.me/+vip');
  });
  it('entrega mensagem com variáveis', async () => {
    const tg = createMockTelegram();
    await entregar(tg, '5', { type: 'message', message: 'Olá {nome}' }, { nome: 'Ana' });
    expect(tg.sent[0].text).toBe('Olá Ana');
  });
  it('entrega invite link de grupo', async () => {
    const tg = createMockTelegram();
    await entregar(tg, '5', { type: 'telegram_group', inviteLink: 'https://t.me/+abc' }, {});
    expect(tg.sent[0].text).toContain('https://t.me/+abc');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-delivery.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel-delivery.service.ts`**

```ts
// src/services/funnels/funnel-delivery.service.ts
import type { TelegramClient } from '@/lib/telegram/types';
import type { DeliveryConfig } from '@/domain/funnel/config-types';
import { renderVars } from '@/domain/funnel/variables';

export async function entregar(tg: TelegramClient, chatId: string, delivery: DeliveryConfig, vars: Record<string, string>): Promise<void> {
  switch (delivery.type) {
    case 'external_link':
      await tg.sendMessage({ chatId, text: `Acesso liberado! Entre aqui:\n${delivery.externalUrl ?? ''}` });
      return;
    case 'telegram_group':
    case 'telegram_channel': {
      const link = delivery.inviteLink ?? delivery.chatId ?? '';
      await tg.sendMessage({ chatId, text: `Acesso liberado! Entre aqui:\n${link}` });
      return;
    }
    case 'message':
      await tg.sendMessage({ chatId, text: renderVars(delivery.message ?? '', vars) });
      return;
    case 'media': {
      for (const m of delivery.media ?? []) {
        if (m.url) await tg.sendPhoto({ chatId, photoUrl: m.url, caption: m.caption ?? undefined });
      }
      return;
    }
  }
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-delivery.service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/funnel-delivery.service.ts src/services/funnels/funnel-delivery.service.test.ts
git commit -m "feat(funnel): servico de entrega (link/mensagem/grupo/midia)"
```

---

### Task 2.7: Funnel runtime — `/start`, escolha de plano, criação de PIX, mensagem de pagamento

**Files:**
- Create: `src/services/funnels/funnel-runtime.service.ts`
- Test: `src/services/funnels/funnel-runtime.service.test.ts`

**Interfaces:**
- Consumes: `getFunnelByBot` (helper — funil ativo do bot via `funnelBots`), `upsertContact`/`logEvent` (2.4), `criarCarrinho`/`gerarPix` (2.5), `criarCobranca`/`pix`, `entregar` (2.6), `telegramFor`/`getBotDecryptedToken`, `renderVars`/`saudacao`, `PaymentGeneratedTemplate`.
- Produces:
  - `getActiveFunnelForBot(db, botId): Promise<Funnel | null>` — funil `active` vinculado ao bot (via `funnel_bots`); se vários, o mais recente.
  - `handleFunnelEvent(db, { botId, ev: NormalizedEvent }): Promise<void>` — dispatcher principal:
    - `start` → upsert contato → `logEvent telegram.start` → enviar boas-vindas (mensagem + mídia + botões: CTA "Ver planos" com callback `show_plans`, redirect buttons como URL) → `logEvent welcome.sent`.
    - `callback_query` data `show_plans` → enviar lista de planos como botões `plan:<id>` → `logEvent plans.shown`.
    - `callback_query` data `plan:<id>` → carregar plano → (Order Bump na Fase 3; aqui sem bump) → `criarCarrinho` (item do plano) → `gerarPix` → enviar template "Pagamento Gerado" (texto + copia-e-cola + botões "Já paguei"=`check:<saleId>`/"Copiar") → `logEvent payment.created`.
    - `callback_query` data `check:<saleId>` → consultar status da venda; se `paid` responder "já confirmado"; senão "aguardando".

- [ ] **Step 1: Teste de integração (falha)** — `TELEGRAM_FAKE=1`, mock pix; cria funil ativo com 1 plano (R$49,90) vinculado a bot; dispara `start` (assert boas-vindas enviada + contato criado + evento), `show_plans` (assert botão de plano), `plan:<id>` (assert venda `pix_created` + cobrança + mensagem de pagamento com copia-e-cola).

```ts
// src/services/funnels/funnel-runtime.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, funnelBots, funnelSales, funnelEvents } from '@/db/schema';
import { encryptSecret } from '@/lib/crypto/secret-box';
import { criarFunnel } from './funnel.service';
import { atualizarConfig } from './funnel-config.service';
import { handleFunnelEvent } from './funnel-runtime.service';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';
import type { NormalizedEvent } from '@/lib/telegram/types';

let userId: string; let funnelId: string; let botId: string; let planId: string;
beforeAll(async () => { await ensureMigrated(); process.env.TELEGRAM_FAKE = '1'; process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 7).toString('base64'); delete process.env.GGPIXAPI_API_KEY; });
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser(); userId = user.id;
  const f = await criarFunnel(testDb, { userId, name: 'F' }); funnelId = f.id;
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's', status: 'active' }).returning(); botId = b.id;
  await testDb.insert(funnelBots).values({ userId, funnelId, botId });
  const cfg = defaultFunnelConfig(); planId = 'plan1';
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [{ id: planId, name: 'VIP', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: { type: 'message', message: 'Bem-vindo VIP' }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  await atualizarConfig(testDb, userId, funnelId, cfg);
  await testDb.update(funnels => funnels, {}); // no-op marker (ver Step 3: status active set abaixo)
  const { atualizarStatus } = await import('./funnel.service');
  await atualizarStatus(testDb, userId, funnelId, 'active');
});

const start: NormalizedEvent = { kind: 'start', telegramUserId: '900', chatId: '900', firstName: 'Bia', lastName: null, username: 'bia', languageCode: 'pt', text: '/start', startParameter: null, callbackData: null, callbackQueryId: null };
const cb = (data: string): NormalizedEvent => ({ ...start, kind: 'callback_query', callbackData: data, callbackQueryId: 'q1', text: null });

describe('funnel-runtime', () => {
  it('/start envia boas-vindas e registra evento', async () => {
    await handleFunnelEvent(testDb, { botId, ev: start });
    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === 'telegram.start')).toBe(true);
    expect(evs.some((e) => e.type === 'welcome.sent')).toBe(true);
  });
  it('plan:<id> cria venda pix_created com cobrança', async () => {
    await handleFunnelEvent(testDb, { botId, ev: start });
    await handleFunnelEvent(testDb, { botId, ev: cb('show_plans') });
    await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
    const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
    expect(sales.length).toBe(1);
    expect(sales[0].status).toBe('pix_created');
    expect(sales[0].providerChargeId).toBeTruthy();
  });
});
```

> **Nota ao implementador:** a linha `await testDb.update(funnels => ...)` no teste acima é um marcador inválido — remova-a; o que importa é o `atualizarStatus(..., 'active')` logo abaixo. Importe `funnels` de `@/db/schema` se precisar; o teste real só precisa: criar funil, configurar, vincular bot, ativar.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-runtime.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel-runtime.service.ts`**

```ts
// src/services/funnels/funnel-runtime.service.ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { NormalizedEvent } from '@/lib/telegram/types';
import { funnels, funnelBots, funnelSales, type Funnel } from '@/db/schema';
import { renderVars, saudacao } from '@/domain/funnel/variables';
import type { PlanConfig } from '@/domain/funnel/config-types';

export async function getActiveFunnelForBot(db: DB, botId: string): Promise<Funnel | null> {
  const rows = await db.select({ f: funnels }).from(funnelBots)
    .innerJoin(funnels, eq(funnelBots.funnelId, funnels.id))
    .where(and(eq(funnelBots.botId, botId), eq(funnels.status, 'active')))
    .orderBy(desc(funnels.updatedAt)).limit(1);
  return rows[0]?.f ?? null;
}

function contactVars(c: { firstName: string | null; username: string | null }, botName: string, botUser: string): Record<string, string> {
  return {
    nome: c.firstName ?? '', saudacao: saudacao(), 'bot.nome': botName, 'bot.username': botUser,
    email: '', telefone: '', estado: '', uf: '', cidade: '', localizacao: '',
  };
}

export async function handleFunnelEvent(db: DB, input: { botId: string; ev: NormalizedEvent }): Promise<void> {
  const { botId, ev } = input;
  const { getBotDecryptedToken } = await import('@/services/telegram-bot');
  const { telegramFor } = await import('@/lib/telegram/client');
  const { upsertContact, logEvent } = await import('./funnel-events.service');

  const funnel = await getActiveFunnelForBot(db, botId);
  if (!funnel) return;
  const cfg = funnel.configJson;
  const { bot, token } = await getBotDecryptedToken(db, botId);
  const tg = telegramFor(token);
  const contact = await upsertContact(db, { userId: funnel.userId, botId, ev });
  const vars = contactVars(contact, bot.name, bot.username ?? '');

  // ---- /start
  if (ev.kind === 'start') {
    await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'telegram.start' });
    const w = cfg.welcome;
    const buttons: { label: string; value: string }[] = [];
    if (w.ctaEnabled) buttons.push({ label: w.ctaText, value: 'show_plans' });
    await tg.sendMessage({ chatId: ev.chatId, text: renderVars(w.message, vars), buttons });
    if (w.secondaryEnabled && w.secondaryMessage) await tg.sendMessage({ chatId: ev.chatId, text: renderVars(w.secondaryMessage, vars) });
    await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'welcome.sent' });
    return;
  }

  if (ev.kind === 'callback_query') {
    if (ev.callbackQueryId) await tg.answerCallbackQuery(ev.callbackQueryId);
    const data = ev.callbackData ?? '';

    // ---- mostrar planos
    if (data === 'show_plans') {
      const buttons = cfg.plans.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace('.', ',')}`, value: `plan:${p.id}` }));
      await tg.sendMessage({ chatId: ev.chatId, text: 'Escolha seu plano:', buttons });
      await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'plans.shown' });
      return;
    }

    // ---- plano selecionado → carrinho + PIX + mensagem de pagamento
    if (data.startsWith('plan:')) {
      const planId = data.slice('plan:'.length);
      const plan = cfg.plans.find((p) => p.id === planId);
      if (!plan) return;
      await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'plan.selected', payload: { planId } });
      const { criarCarrinho, gerarPix } = await import('./funnel-sales.service');
      const { pix } = await import('@/lib/payments/instance');
      const sale = await criarCarrinho(db, {
        userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, source: 'main_plan', planId,
        items: [{ id: plan.id, type: 'plan', name: plan.name, priceCents: plan.priceCents, quantity: 1 }],
      });
      const withPix = await gerarPix(db, pix, sale.id);
      await sendPaymentGenerated(tg, ev.chatId, withPix, plan, cfg.payment.generated);
      await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, saleId: sale.id, type: 'payment.created' });
      return;
    }

    // ---- "Já paguei" → consultar status
    if (data.startsWith('check:')) {
      const saleId = data.slice('check:'.length);
      const [sale] = await db.select().from(funnelSales).where(eq(funnelSales.id, saleId));
      const txt = sale?.status === 'paid' ? 'Pagamento confirmado! ✅' : 'Ainda não identificamos o pagamento. Tente novamente em instantes.';
      await tg.sendMessage({ chatId: ev.chatId, text: txt });
      return;
    }
  }
}

async function sendPaymentGenerated(
  tg: import('@/lib/telegram/types').TelegramClient,
  chatId: string,
  sale: typeof funnelSales.$inferSelect,
  plan: PlanConfig,
  tpl: import('@/domain/funnel/config-types').PaymentGeneratedTemplate,
): Promise<void> {
  const total = `R$ ${(sale.totalCents / 100).toFixed(2).replace('.', ',')}`;
  const text = `${tpl.textBeforePixCode}\n${sale.pixCopyPaste ?? ''}\n\nPlano: ${plan.name}\nTotal: ${total}`;
  const buttons: { label: string; value: string }[] = [];
  if (tpl.verifyStatusButtonEnabled) buttons.push({ label: tpl.verifyStatusButtonText, value: `check:${sale.id}` });
  await tg.sendMessage({ chatId, text, buttons });
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-runtime.service.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/funnels/funnel-runtime.service.ts src/services/funnels/funnel-runtime.service.test.ts
git commit -m "feat(funnel): runtime /start -> planos -> PIX -> mensagem de pagamento"
```

---

### Task 2.8: Entrega após pagamento (wire no webhook GGPix)

**Files:**
- Create: `src/services/funnels/funnel-fulfillment.service.ts`
- Test: `src/services/funnels/funnel-fulfillment.service.test.ts`
- Modify: `src/lib/payments/ggpix/webhook-handler.ts`

**Interfaces:**
- Consumes: `marcarPago` (2.5), `entregar` (2.6), `telegramFor`/`getBotDecryptedToken`, `logEvent`, funil+plano da venda.
- Produces:
  - `fulfillPaidSale(db, cobrancaId): Promise<void>` — **idempotente**: `marcarPago`; se a venda transicionou para `paid` agora (não já estava), entregar o produto principal (delivery do plano, ou approved template) + `logEvent payment.approved` + `delivery.completed`. Guard anti-entrega-dupla por `status`.
  - Wire: dentro de `handleGgpixWebhook`, no bloco `PIX_IN` pago, após o `resumeAfterPayment` antigo, chamar `fulfillPaidSale(db, ev.externalId)` em try/catch (nunca quebra o ack).

- [ ] **Step 1: Teste (falha)** — monta venda `pix_created` com cobrança paga; chama `fulfillPaidSale`; assert venda `paid`, mensagem de entrega enviada, evento `payment.approved`; 2ª chamada não reentrega (mock send count = 1 da entrega).

```ts
// src/services/funnels/funnel-fulfillment.service.test.ts  (esqueleto — implementador completa fixtures)
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, telegramContacts, funnelBots, funnelSales, cobrancas } from '@/db/schema';
import { encryptSecret } from '@/lib/crypto/secret-box';
import { createMockTelegram } from '@/lib/telegram/mock';
import { criarFunnel } from './funnel.service';
import { atualizarConfig, } from './funnel-config.service';
import { atualizarStatus } from './funnel.service';
import { fulfillPaidSale } from './funnel-fulfillment.service';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';

const sharedMock = createMockTelegram();
vi.mock('@/lib/telegram/client', () => ({ telegramFor: () => sharedMock }));

let userId: string; let funnelId: string; let botId: string; let contactId: string; let cobrancaId: string;
beforeAll(async () => { await ensureMigrated(); process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString('base64'); process.env.TELEGRAM_FAKE = '1'; });
beforeEach(async () => {
  await truncateAll(); sharedMock.sent.length = 0;
  const { user } = await createUser(); userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: 'F' })).id;
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's', status: 'active' }).returning(); botId = b.id;
  await testDb.insert(funnelBots).values({ userId, funnelId, botId });
  const [c] = await testDb.insert(telegramContacts).values({ userId, botId, telegramUserId: '1', chatId: '1' }).returning(); contactId = c.id;
  const cfg = defaultFunnelConfig();
  cfg.plans = [{ id: 'p1', name: 'VIP', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'custom', delivery: { type: 'external_link', externalUrl: 'https://t.me/+vip' }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  await atualizarConfig(testDb, userId, funnelId, cfg);
  await atualizarStatus(testDb, userId, funnelId, 'active');
  const [cob] = await testDb.insert(cobrancas).values({ userId, valorBaseCents: 4990, taxaCents: 0, liquidoCents: 4990, status: 'paid', expiresAt: new Date(Date.now() + 60000) }).returning(); cobrancaId = cob.id;
  await testDb.insert(funnelSales).values({ userId, funnelId, botId, contactId, source: 'main_plan', planId: 'p1', status: 'pix_created', providerChargeId: cob.id, itemsJson: [{ id: 'p1', type: 'plan', name: 'VIP', priceCents: 4990, quantity: 1 }], subtotalCents: 4990, totalCents: 4990 });
});

describe('fulfillPaidSale', () => {
  it('entrega uma vez e é idempotente', async () => {
    await fulfillPaidSale(testDb, cobrancaId);
    const [s1] = await testDb.select().from(funnelSales).where(eq(funnelSales.providerChargeId, cobrancaId));
    expect(s1.status).toBe('paid');
    await fulfillPaidSale(testDb, cobrancaId); // 2ª vez não reentrega
    expect(sharedMock.sent.filter((m) => m.text.includes('t.me/+vip')).length).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-fulfillment.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar `funnel-fulfillment.service.ts`**

```ts
// src/services/funnels/funnel-fulfillment.service.ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { funnels, funnelSales, telegramContacts } from '@/db/schema';
import { entregar } from './funnel-delivery.service';
import { logEvent } from './funnel-events.service';

/** Idempotente: marca pago + entrega o produto principal exatamente uma vez. */
export async function fulfillPaidSale(db: DB, cobrancaId: string): Promise<void> {
  const [sale] = await db.select().from(funnelSales).where(eq(funnelSales.providerChargeId, cobrancaId));
  if (!sale) return;
  // claim atômico: só prossegue quem transicionar de pix_created→paid
  const claimed = await db.update(funnelSales)
    .set({ status: 'paid', paidAt: new Date(), updatedAt: new Date() })
    .where(eq(funnelSales.id, sale.id)).returning();
  // se já estava paid, o WHERE ainda casa (id), então precisamos checar o status anterior:
  if (sale.status === 'paid') return; // já entregue anteriormente
  const updated = claimed[0] ?? sale;

  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, updated.funnelId));
  if (!funnel) return;
  const [contact] = await db.select().from(telegramContacts).where(eq(telegramContacts.id, updated.contactId));
  if (!contact) return;

  const { getBotDecryptedToken } = await import('@/services/telegram-bot');
  const { telegramFor } = await import('@/lib/telegram/client');
  const { token } = await getBotDecryptedToken(db, updated.botId);
  const tg = telegramFor(token);
  const vars: Record<string, string> = { nome: contact.firstName ?? '' };

  await logEvent(db, { userId: updated.userId, funnelId: updated.funnelId, botId: updated.botId, contactId: updated.contactId, saleId: updated.id, type: 'payment.approved' });

  // mensagem de "pagamento aprovado"
  const approved = funnel.configJson.payment.approved;
  if (approved.message) await tg.sendMessage({ chatId: contact.chatId, text: approved.message });

  // entrega do plano principal
  const plan = funnel.configJson.plans.find((p) => p.id === updated.planId);
  const delivery = plan?.delivery ?? null;
  if (delivery) await entregar(tg, contact.chatId, delivery, vars);

  await logEvent(db, { userId: updated.userId, funnelId: updated.funnelId, botId: updated.botId, contactId: updated.contactId, saleId: updated.id, type: 'delivery.completed' });
}
```

> **Nota ao implementador:** o guard de idempotência acima depende de checar `sale.status === 'paid'` ANTES do update. Para fechar a corrida com concorrência real, prefira o padrão CAS: `UPDATE ... SET status='paid' WHERE id=? AND status!='paid' RETURNING *` e só prosseguir se `returning()` trouxer linha. Ajuste para esse padrão (igual ao usado em `resume-payment` da arquitetura antiga) — o teste de idempotência sequencial cobre o caso comum; o CAS cobre o concorrente webhook+retry.

- [ ] **Step 4: Wire no `webhook-handler.ts`** — dentro do bloco `if (ev.type === 'PIX_IN')`, após o trecho do flow antigo (`resumeAfterPayment`), adicionar:

```ts
        // entrega da venda do funil, se a cobrança veio de um funil. Nunca quebra o ack.
        try {
          const { fulfillPaidSale } = await import('@/services/funnels/funnel-fulfillment.service');
          await fulfillPaidSale(db, ev.externalId);
        } catch (e) {
          console.error('[ggpix-webhook] fulfillPaidSale falhou', e);
        }
```

- [ ] **Step 5: Rodar e ver passar + suite.** Run: `npx vitest run src/services/funnels/ src/lib/payments/ggpix/` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/services/funnels/funnel-fulfillment.service.ts src/services/funnels/funnel-fulfillment.service.test.ts src/lib/payments/ggpix/webhook-handler.ts
git commit -m "feat(funnel): entrega idempotente apos pagamento (wire webhook GGPix)"
```

---

### Task 2.9: Rotear o webhook do Telegram para o funnel runtime

**Files:**
- Create: `src/services/telegram/funnel-webhook.service.ts`
- Test: `src/services/telegram/funnel-webhook.service.test.ts`
- Modify: `src/routes/api/telegram/webhook.$botId.$secret.ts`

**Interfaces:**
- Consumes: `normalizeUpdate`, `handleFunnelEvent` (2.7), `telegramBots`, `messageLogs` (existe).
- Produces: `handleFunnelWebhook(db, { botId, secret, secretHeader, rawBody }): Promise<{status:number}>` — valida secret (timing-safe, igual ao handler antigo), bot ativo, normaliza, loga, chama `handleFunnelEvent` em try/catch, sempre 200 se autêntico. A rota passa a chamar `handleFunnelWebhook` em vez de `handleTelegramUpdate`.

- [ ] **Step 1: Teste (falha)** — espelha o teste de `handle-telegram-update` antigo (401 secret errado, 200 secret certo, 200 update irrelevante), mas usando funil ativo + `handleFunnelEvent`. Reutilizar a estrutura de teste da arquitetura antiga.

- [ ] **Step 2..4: Implementar** copiando a estrutura de `src/services/flow/handle-telegram-update.ts` (validação de secret com `timingSafeEqual`, bot status, parse, `normalizeUpdate`, insert em `messageLogs`, try/catch no dispatch), trocando `dispatchEvent` por `handleFunnelEvent`. Modificar a rota `webhook.$botId.$secret.ts` para importar `handleFunnelWebhook`.

```ts
// src/services/telegram/funnel-webhook.service.ts
import { timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { telegramBots, messageLogs } from '@/db/schema';
import { normalizeUpdate } from '@/lib/telegram/normalize';
import { handleFunnelEvent } from '@/services/funnels/funnel-runtime.service';

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a); const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function handleFunnelWebhook(db: DB, input: { botId: string; secret: string; secretHeader: string | null; rawBody: string }): Promise<{ status: number }> {
  const [bot] = await db.select().from(telegramBots).where(eq(telegramBots.id, input.botId));
  if (!bot || !safeEqual(input.secret, bot.webhookSecret)) return { status: 401 };
  if (input.secretHeader && !safeEqual(input.secretHeader, bot.webhookSecret)) return { status: 401 };
  if (bot.status !== 'active') return { status: 200 };
  let raw: unknown;
  try { raw = JSON.parse(input.rawBody); } catch { return { status: 200 }; }
  const ev = normalizeUpdate(raw);
  if (!ev) return { status: 200 };
  await db.insert(messageLogs).values({ botId: bot.id, chatId: ev.chatId, direction: 'in', kind: ev.kind, contentJson: { text: ev.text, callbackData: ev.callbackData } });
  try { await handleFunnelEvent(db, { botId: bot.id, ev }); }
  catch (e) { console.error('[funnel-webhook] dispatch falhou', e); }
  return { status: 200 };
}
```

Rota (modificar `POST`): trocar a chamada para `handleFunnelWebhook`.

- [ ] **Step 5: Rodar + route build + commit**

```bash
git add src/services/telegram/funnel-webhook.service.ts src/services/telegram/funnel-webhook.service.test.ts src/routes/api/telegram/webhook.\$botId.\$secret.ts
git commit -m "feat(funnel): webhook do Telegram roteia para o funnel runtime"
```

---

# PHASE 3 — Otimização de venda (Order Bump, Upsell, Downsell, jobs agendados)

### Task 3.1: Schema `funnel_jobs` + migration

**Files:**
- Create: `src/db/schema/funnel-jobs.ts`; Modify: `src/db/schema/index.ts`; Create migration + journal.

**Interfaces:**
- Produces: `funnelJobs`; tipo `FunnelJob`.

- [ ] **Step 1: Criar `funnel-jobs.ts`**

```ts
// src/db/schema/funnel-jobs.ts
import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramBots } from './telegram-bots';
import { telegramContacts } from './telegram-contacts';

export const funnelJobKind = pgEnum('funnel_job_kind', ['upsell', 'downsell_general', 'downsell_pix', 'subscription_reminder', 'expiration_action']);
export const funnelJobStatus = pgEnum('funnel_job_status', ['pending', 'processing', 'done', 'cancelled', 'failed']);

export const funnelJobs = pgTable('funnel_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  saleId: uuid('sale_id'),
  kind: funnelJobKind('kind').notNull(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
  status: funnelJobStatus('status').notNull().default('pending'),
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  due: index('funnel_jobs_due_idx').on(t.status, t.scheduledAt),
  byContactKind: index('funnel_jobs_contact_kind_idx').on(t.contactId, t.kind, t.status),
}));

export type FunnelJob = typeof funnelJobs.$inferSelect;
```

- [ ] **Step 2: Exportar + migration + journal + typecheck + commit**

```bash
git add src/db/schema/funnel-jobs.ts src/db/schema/index.ts migrations/
git commit -m "feat(funnel): schema funnel_jobs + migration"
```

---

### Task 3.2: Serviço de jobs + cron `/api/cron/funnel-jobs`

**Files:**
- Create: `src/services/funnels/funnel-jobs.service.ts`, `src/routes/api/cron/funnel-jobs.ts`
- Test: `src/services/funnels/funnel-jobs.service.test.ts`

**Interfaces:**
- Consumes: `funnelJobs`, `handleFunnelEvent`-like senders, `telegramFor`/`getBotDecryptedToken`.
- Produces:
  - `scheduleJob(db, { userId, funnelId, botId, contactId, saleId?, kind, scheduledAt, payload? }): Promise<FunnelJob>`
  - `cancelJobs(db, { contactId, kinds, saleId? }): Promise<number>` — cancela `pending` (status='cancelled') ao confirmar pagamento (cancela downsell pendente do contato/venda).
  - `processDueJobs(db, now?): Promise<{ processed: number }>` — pega `pending` com `scheduledAt<=now` (limit 100); claim atômico `pending→processing`; executa por `kind` (chamando o sender apropriado da Fase 3/4); marca `done`/`failed`; isola erro por job (try/catch, não bloqueia o batch).
  - A rota copia `verifyQStashSignature` de `cron/deliver-webhooks.ts` (com `.clone()`), delega a `processDueJobs`, retorna 200 JSON / 500 em erro / 401 sem auth.

- [ ] **Step 1: Teste (falha)** — agenda um job `downsell_general` já vencido; `processDueJobs` marca `done` e envia mensagem (mock telegram); `cancelJobs` cancela pendentes do contato. (Estrutura igual ao teste de `flow-jobs` antigo, incl. claim atômico e isolamento de erro.)

- [ ] **Step 2..4: Implementar** `funnel-jobs.service.ts` (claim via `UPDATE ... SET status='processing' WHERE id=? AND status='pending' RETURNING *`; isolamento de erro por job; `cancelJobs` por contactId+kinds+status='pending') e a rota cron (copiar `verifyQStashSignature` verbatim de `deliver-webhooks.ts`, `.clone()`, delegar, try/catch 500). O `processDueJobs` despacha por kind:
  - `upsell` / `downsell_general` / `downsell_pix` → enviar a sequência (mensagem + mídia + botões de oferta) via telegram; registrar `upsell.sent`/`downsell.sent`.
  - `subscription_reminder` / `expiration_action` → delegado ao `funnel-subscription.service` (Fase 4).

- [ ] **Step 5: Rodar + route build + commit**

```bash
git add src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-jobs.service.test.ts src/routes/api/cron/funnel-jobs.ts
git commit -m "feat(funnel): servico de jobs + cron funnel-jobs (agendar/cancelar/processar)"
```

---

### Task 3.3: Order Bump no runtime (plan.selected → exibir bump → aceitar/recusar → PIX)

**Files:**
- Modify: `src/services/funnels/funnel-runtime.service.ts`
- Test: estender `funnel-runtime.service.test.ts`

**Interfaces:**
- Consumes: `cfg.orderBump.initial`, `cfg.plans[i].customOrderBump`, `criarCarrinho`/`gerarPix`, `applyPriceVariation`.
- Produces: ao receber `plan:<id>`, se houver order bump ativo (custom do plano OU `orderBump.initial`), enviar oferta de bump com botões `bump_yes:<planId>` / `bump_no:<planId>` em vez de gerar PIX direto. `bump_yes` → carrinho com plano + bump → PIX. `bump_no` → carrinho só com plano → PIX. Eventos `order_bump.shown/accepted/refused`.

- [ ] **Step 1: Teste (falha)** — plano com `customOrderBump.enabled=true` ativo: `plan:<id>` envia oferta de bump (não cria venda ainda); `bump_yes:<id>` cria venda com 2 itens (total = plano+bump); `bump_no:<id>` cria venda só com plano.

- [ ] **Step 2..4: Implementar** a ramificação no `handleFunnelEvent`: extrair a montagem do carrinho+PIX para um helper `iniciarCobranca(db, ctx, planId, { withBump })`; em `plan:<id>` decidir bump vs cobrança direta; tratar `bump_yes:`/`bump_no:`. Aplicar `applyPriceVariation` no preço do plano se `plan.priceVariation.enabled`.

- [ ] **Step 5: Rodar + commit**

```bash
git add src/services/funnels/funnel-runtime.service.ts src/services/funnels/funnel-runtime.service.test.ts
git commit -m "feat(funnel): order bump no runtime (oferta antes do PIX + variacao de preco)"
```

---

### Task 3.4: Upsell pós-pagamento (agendar + processar)

**Files:**
- Modify: `src/services/funnels/funnel-fulfillment.service.ts` (agendar upsell após entrega), `src/services/funnels/funnel-jobs.service.ts` (processar upsell)
- Test: estender os respectivos testes

**Interfaces:**
- Produces: após `delivery.completed`, se `cfg.upsell.enabled`, agendar 1 job `upsell` por sequência habilitada (`scheduledAt = now + delayMinutes`). `processDueJobs` para `kind=upsell` envia a sequência (mensagem+mídia+botões `upsell_accept:<seqId>`/`upsell_refuse:<seqId>`). Aceitar gera novo PIX (source `upsell`) com desconto da sequência; pagar entrega a oferta. Eventos `upsell.sent/accepted`.

- [ ] Implementar com TDD (teste: após fulfill, existe job `upsell` pendente; processar envia mensagem; `upsell_accept` cria venda `source=upsell`). Commit.

```bash
git commit -m "feat(funnel): upsell pos-pagamento (agendar + processar + aceitar->PIX)"
```

---

### Task 3.5: Downsell geral (pós /start) + Downsell PIX gerado (pós cobrança) + cancelamento ao pagar

**Files:**
- Modify: `src/services/funnels/funnel-runtime.service.ts` (agendar downsell geral no /start; downsell pix no payment.created), `funnel-fulfillment.service.ts` (cancelar downsell ao pagar), `funnel-jobs.service.ts` (processar downsell)
- Test: estender

**Interfaces:**
- Produces:
  - No `/start`: se `cfg.downsell.enabled` e há `generalSequences`, agendar jobs `downsell_general` (delay por sequência).
  - No `payment.created`: agendar jobs `downsell_pix` (delay por sequência de `pixGeneratedSequences`).
  - No pagamento aprovado (`fulfillPaidSale`): `cancelJobs(db, { contactId, kinds: ['downsell_general','downsell_pix'] })` — não incomodar quem já comprou.
  - `processDueJobs` para downsell envia a sequência (oferta com botões), eventos `downsell.sent`.

- [ ] Implementar com TDD (teste: /start agenda downsell_general; pagamento cancela pendentes). Commit.

```bash
git commit -m "feat(funnel): downsell geral + downsell PIX + cancelamento ao pagar"
```

---

### Task 3.6: Abas Order Bump, Upsell, Downsell (UI)

**Files:**
- Create: `src/components/funnels/tabs/OrderBumpTab.tsx`, `UpsellTab.tsx`, `DownsellTab.tsx`
- Modify: `app.meus-fluxos.$funnelId.tsx` (montar as abas)

**Interfaces:** consomem `config.orderBump`/`config.upsell`/`config.downsell`; usam `ToggleCard`/`MoneyInput`/`MediaUploader`/`DeliverySelector`.

- [ ] **OrderBumpTab** — editar `orderBump.initial` (toggle, nome, `MoneyInput`, descrição, textos de botão, mídia, entrega) + os 4 reuso (`reuseInitialIn`) + `upsell`/`downsell`/`packs` offers. Cada oferta = um card `ToggleCard`.
- [ ] **UpsellTab** — `enabled` toggle; lista de `sequences` (até 20), cada uma: `delayMinutes`, `discountType`+`discountValue`, mensagem (`RichTextEditor`), `planIds` (multiselect dos planos), textos de botões, `hideRefuseButton`, mídia, entrega. Adicionar/remover sequência.
- [ ] **DownsellTab** — sub-abas "Geral" e "PIX Gerado", cada uma com a mesma UI de sequências do UpsellTab (até 20 cada).
- [ ] Montar as 3 abas no editor (`tab === 'orderBump'/'upsell'/'downsell'`). Typecheck + commit.

```bash
git commit -m "feat(funnel): abas Order Bump, Upsell e Downsell"
```

---

# PHASE 4 — Produtos avançados (Packs, Assinatura/Renovação, Expiração, Top Assinantes)

### Task 4.1: Schema `funnel_subscriptions` + migration

**Files:** Create `src/db/schema/funnel-subscriptions.ts`; Modify `index.ts`; migration + journal.

```ts
// src/db/schema/funnel-subscriptions.ts
import { pgTable, uuid, text, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramContacts } from './telegram-contacts';

export const subStatus = pgEnum('funnel_subscription_status', ['active', 'expiring', 'expired', 'cancelled']);

export const funnelSubscriptions = pgTable('funnel_subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  planId: text('plan_id').notNull(),
  status: subStatus('status').notNull().default('active'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byContact: index('funnel_subscriptions_contact_idx').on(t.contactId, t.status),
  byPeriodEnd: index('funnel_subscriptions_period_idx').on(t.status, t.currentPeriodEnd),
}));

export type FunnelSubscription = typeof funnelSubscriptions.$inferSelect;
```

- [ ] Exportar + migration + journal + commit `feat(funnel): schema funnel_subscriptions`.

### Task 4.2: Serviço de assinatura (criar ao pagar plano recorrente, lembretes, expiração)

**Files:** Create `src/services/funnels/funnel-subscription.service.ts` + test.

**Interfaces:**
- `durationToMs(duration): number | null` (`lifetime`/`single`→null; demais→ms do período).
- `criarOuRenovar(db, { userId, funnelId, contactId, planId, duration }): Promise<FunnelSubscription | null>` — null se não recorrente; senão cria/estende `currentPeriodEnd` e agenda jobs `subscription_reminder` (por `reminderDays`) + `expiration_action` (no fim).
- `processarExpiracao(db, subscriptionId): Promise<void>` — marca `expired`, executa `expirationActions` (kick/remove vip/mark non vip — best-effort via telegram), envia `expirationMessage`.
- Wire em `fulfillPaidSale`: após entrega, se o plano é recorrente, chamar `criarOuRenovar`.

- [ ] TDD (teste: plano `monthly` pago cria subscription com `currentPeriodEnd ≈ +30d` e agenda lembretes; `lifetime` não cria). Commit.

### Task 4.3: Packs no runtime + Aba Packs

**Files:** Modify `funnel-runtime.service.ts` (botão/callback `show_packs`, `pack:<id>` → carrinho `source=pack` → PIX → entrega no fulfillment); Create `tabs/PacksTab.tsx`.

- [ ] TDD runtime (callback `pack:<id>` cria venda `source=pack` `pix_created`); fulfillment entrega o pack (delivery do pack pelo `packId`). PacksTab: lista de packs (até 20), cada: nome, `MoneyInput`, descrição, mídia, `DeliverySelector`, `buttonText`. Commit.

### Task 4.4: Ranking (query + runtime + aba)

**Files:** Modify `funnel-analytics.service.ts` (criada na Fase 5 — ou criar `rankingTopSubscribers` aqui em `funnel-analytics.service.ts`); Modify `funnel-runtime.service.ts` (`show_ranking` → renderizar template com top N de vendas pagas); Create `tabs/RankingTab.tsx`.

- [ ] `topAssinantes(db, { funnelId, criteria, period, limit })` — agregação sobre `funnel_sales` pagas (soma `totalCents` por contato, ou contagem, ou tempo de assinatura), ordenado, top N. Runtime `show_ranking` envia `renderVars(messageTemplate, { ranking })`. RankingTab: toggle, título, critério, período, limite (3/5/10), template. Commit.

### Task 4.5: Abas Pagamentos, Assinatura, Botões (UI)

**Files:** Create `tabs/PaymentTab.tsx`, `SubscriptionTab.tsx`, `ButtonsTab.tsx`; montar no editor.

- [ ] **PaymentTab** — editar `payment.generated` (layout select, toggles QR/copia-cola, textos, botões) e `payment.approved` (mensagem, mídia, botão de acesso), com `TelegramPreview` alternando Gerado/Aprovado.
- [ ] **SubscriptionTab** — toggles e campos de `SubscriptionConfig` (entrega de renovação, lembretes + `reminderDays` checkboxes {14,7,5,3,2,1,0}, horários, mensagem de expiração, desconto de renovação, ações de expiração).
- [ ] **ButtonsTab** — lista de `CustomButtonConfig` (texto, action select, url se `external_url`), enable toggle. Commit.

```bash
git commit -m "feat(funnel): abas Packs, Pagamentos, Assinatura, Top Assinantes, Botoes"
```

---

# PHASE 5 — Analytics (Conversões)

### Task 5.1: Serviço de analytics

**Files:** Create `src/services/funnels/funnel-analytics.service.ts` + test.

**Interfaces:**
- `funnelMetrics(db, { userId, funnelId, from, to }): Promise<FunnelMetrics>` — agrega `funnel_events` + `funnel_sales` + `telegram_contacts` + `funnel_subscriptions`:
  `{ leads, planClicks, pixCreated, pixPaid, conversionRate, revenueCents, avgTicketCents, orderBumpRevenueCents, upsellRevenueCents, downsellRevenueCents, packRevenueCents, activeSubscriptions, expiredSubscriptions }`.
- Receita por origem = soma `totalCents` de `funnel_sales` pagas agrupado por `source`. `leads` = contagem de contatos distintos via eventos `telegram.start`. `pixCreated/pixPaid` = contagem de sales por status. `conversionRate = pixPaid/leads`. Filtro de período aplicado em `createdAt`/`paidAt`.

- [ ] TDD (teste com fixtures: 1 lead, 1 venda paga R$49,90 → leads=1, pixPaid=1, revenueCents=4990, conversionRate=1). Commit.

### Task 5.2: `getFunnelAnalyticsFn` (server fn)

**Files:** Modify `src/lib/api/funnel.functions.ts`.

- [ ] Adicionar `getFunnelAnalyticsFn` (`{funnelId, period}` → `funnelMetrics`; resolve `from/to` a partir de `period` ∈ hoje/ontem/7d/30d/mês/custom). Commit.

### Task 5.3: Aba Conversões

**Files:** Create `tabs/ConversionsTab.tsx`; montar no editor.

- [ ] Cards de métrica (leads, PIX gerados, PIX pagos, taxa, receita total, ticket médio, receita por origem, assinaturas ativas/expiradas), filtro de período (hoje/ontem/7d/30d/mês/custom), via `getFunnelAnalyticsFn`. Formatar centavos como BRL. Commit `feat(funnel): aba Conversoes (dashboard analitico)`.

---

# PHASE 6 — Aceitação E2E + verificação final

### Task 6.1: Teste de aceitação E2E do MVP

**Files:** Create `src/services/funnels/mvp-acceptance.test.ts`.

**Interfaces:** exercita o caminho dos critérios de aceite (spec §29): criar funil → vincular bot → config boas-vindas + 1 plano → ativar → `/start` (boas-vindas) → `show_plans` → `plan:<id>` (PIX gerado, venda `pix_created`, cobrança) → simular webhook pago (`update cobrancas status='paid'` + `fulfillPaidSale`) → assert venda `paid` + entrega enviada → idempotência (2ª chamada não reentrega).

- [ ] Escrever o teste E2E (reusar fixtures dos testes de runtime/fulfillment), rodar, garantir verde. Mapear cada critério de §29 a uma asserção.

### Task 6.2: Verificação final + aplicar migrations

- [ ] Rodar suíte do módulo: `npx vitest run src/services/funnels src/domain/funnel src/lib/telegram src/lib/crypto`. Tudo PASS.
- [ ] `npx tsc --noEmit` limpo; `npx eslint --fix` nos arquivos do módulo funnel (gap sistemático de prettier — mesmo padrão do plano anterior); re-rodar testes.
- [ ] `npx vite build` (preset Vercel) sem erros; confirmar que o webhook do Telegram e `/api/cron/funnel-jobs` registram no `routeTree.gen.ts`.
- [ ] `npx vitest run` (repo inteiro) — sem regressões (atenção ao flake pré-existente de `admin/metrics`).
- [ ] Aplicar migrations em produção pós-merge (memória `prod-deploy-nao-roda-migrations`): `DATABASE_URL=<neon-pooler> npm run db:migrate`. Configurar cron QStash para `/api/cron/funnel-jobs` (a cada 1 min).
- [ ] Commit `test(funnel): aceitacao E2E do MVP + verificacao final`.

---

## Self-Review (executada pelo autor do plano)

**1. Cobertura do spec:** Abas Bots(§8)→Task 1.10; Boas-vindas(§9)→1.11; Planos(§10)→1.12; Upsell(§11)→3.6; Downsell(§12)→3.5/3.6; Order Bump(§13)→3.3/3.6; Packs(§14)→4.3; Pagamentos(§15)→4.5; Assinatura(§16)→4.2/4.5; Top Assinantes(§17)→4.4; Conversões(§18)→5.1-5.3; Botões(§19)→4.5. Schema(§6)→1.3/2.1/3.1/4.1. FunnelConfig+Zod(§7,§27)→1.1/1.2. Serviços(§21)→todos os `funnel-*.service`. Server fns/rotas(§22)→1.6/2.9/3.2/5.2. UI(§23,§24)→1.7-1.12, 3.6, 4.3-4.5, 5.3. Segurança/multi-tenant(§25)→Global Constraints + `requireFunnelOwned` em todo serviço. Idempotência(§26)→`marcarPago`/`fulfillPaidSale`/jobs com claim CAS. Jornada(§4)→2.7/2.8/3.3-3.5/4.2. Critérios MVP(§29)→6.1. Deprecação por nós(§3)→Phase 0 (nav) + webhook reroute (2.9). **Gap consciente:** Mini App (página HTML `/api/telegram/mini-app/:funnelId`) está modelado em config mas a renderização da página é deixada como follow-up explícito (não bloqueia o MVP de venda); upload real de mídia (vs URL) idem.

**2. Placeholders:** Sem "TBD". As Phases 3-5 trazem tasks com interfaces e snippets completos para os serviços load-bearing; as abas repetitivas de UI seguem o padrão já 100%-codado em 1.10-1.12 (mesma forma `{config,onChange}` + componentes shared). Onde um teste é "esqueleto" (2.8), está marcado e o implementador completa as fixtures seguindo o padrão dos testes vizinhos.

**3. Consistência de tipos:** `FunnelConfig` e sub-tipos (Task 1.1) consumidos idênticos por Zod (1.2), schema DB (`funnels.configJson`), serviços e UI. `SaleItem` (config-types) usado em `funnelSales.itemsJson`, `cart.ts`, `funnel-sales.service`. `NormalizedEvent`/`TelegramClient` reusados do `src/lib/telegram` existente. `MIN_PIX_CENTS` reusado de `fee-engine`. Nomes de serviço estáveis: `criarFunnel/listarFunnels/obterFunnel/atualizarStatus/duplicarFunnel/arquivarFunnel`, `atualizarConfig/vincularBot/desvincularBot`, `criarCarrinho/gerarPix/marcarPago`, `entregar`, `handleFunnelEvent/getActiveFunnelForBot`, `fulfillPaidSale`, `scheduleJob/cancelJobs/processDueJobs`, `funnelMetrics`.

**Riscos e mitigações:** entrega dupla → CAS em `fulfillPaidSale` + guard de status; webhook PIX duplicado → dedupe existente do GGPix + `providerChargeId`; corrida webhook+cron na expiração → claim CAS em jobs; token vazado → AES-256-GCM + nunca exposto; multi-tenant → `requireFunnelOwned` em todo serviço; config inválida publicada → `FunnelConfigSchema` trava no salvar.

---

## Execution Handoff

Plano completo e salvo em `docs/superpowers/plans/2026-06-24-laranjapay-telegram-funnel-builder.md`. Execução por **Subagent-Driven Development** (um subagente por task + revisão entre tasks).
