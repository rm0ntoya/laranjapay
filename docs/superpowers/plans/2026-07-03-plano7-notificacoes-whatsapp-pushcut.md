# Plano 7 — Notificações Automáticas (WhatsApp + Pushcut) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Status: BACKLOG — não entra na ordem de execução do `plano6-master-orquestracao.md` até o dono priorizar.** Ver seção "Fila de ideias" do master.

**Goal:** Dois canais de notificação automática pro usuário da plataforma (merchant, não pagador):
1. **WhatsApp** — eventos de conta (aprovada, reprovada, suspensa) via mensagem de texto simples, reaproveitando a sessão `platform` já existente (Plano 1 — BYON).
2. **Pushcut** (app iOS de notificação via webhook) — o usuário cola sua própria API key do Pushcut nas configurações, escolhe quais eventos quer receber (PIX gerado, PIX pago, PIX enviado, venda no bot Telegram, venda no funil WhatsApp, KYC aprovado/reprovado, etc.), e cada evento habilitado dispara uma notificação push real no iPhone dele.

**Architecture:** A plataforma já tem um sistema de notificação in-app centralizado: `criarNotificacao(tx, userId, { tipo, titulo, mensagem })` em `src/services/notificacoes.ts`, chamado de poucos pontos hoje (`src/services/webhook.ts` nos eventos `pix_recebido`/`pix_enviado_concluido`/`pix_enviado_falhou`; `src/services/kyc.ts` nos eventos `kyc_aprovado`/`kyc_rejeitado`). Esse é o ponto de fan-out natural: em vez de espalhar chamadas HTTP pro Pushcut e pro WhatsApp em cada handler de evento, `criarNotificacao` passa a, ALÉM de gravar a notificação in-app, também chamar um `dispatchExternalNotification(db, userId, { tipo, titulo, mensagem })` que:
- Confere as preferências do usuário numa tabela nova `notification_channels` (Pushcut API key + lista de eventos habilitados; toggle de WhatsApp).
- Se WhatsApp habilitado E o evento é dos "críticos de conta" (kyc_aprovado/kyc_rejeitado/conta_suspensa) → manda texto simples via sessão `platform` (mesmo endpoint `POST /send` do EC2 Baileys já usado em `cobranca-reminders.ts`/`broadcast-whatsapp.ts`, sessionId fixo `platform`).
- Se Pushcut configurado E o `tipo` do evento está na lista de eventos habilitados do usuário → `POST https://api.pushcut.io/v1/notifications/{notificationName}` com header `API-Key: <chave do usuário>` e body `{ title, text }`.

Isso significa que, pra cobrir os eventos que o dono pediu (PIX gerado, PIX pago, PIX enviado, venda Telegram, venda WhatsApp), a maior parte do trabalho real é GARANTIR que cada um desses pontos já chama `criarNotificacao` com um `tipo` distinto e reconhecível — hoje `pix_recebido`/`pix_enviado_concluido`/`pix_enviado_falhou` já chamam; "PIX gerado" (cobrança criada, ainda não paga) e "venda no bot Telegram"/"venda no funil WhatsApp" (funil de vendas do Plano funnel-builder, arquivo `src/services/flow-runtime.ts` — a confirmar o nome exato do handler de pagamento confirmado do funil) provavelmente NÃO chamam `criarNotificacao` hoje e precisam ganhar a chamada.

**Tech Stack:** Pushcut Web API (`https://api.pushcut.io/v1/notifications/{name}`, auth via header `API-Key`, corpo JSON `{title, text}` — API pública, sem SDK, chamada via `fetch` direto), WhatsApp via infra Baileys/EC2 já existente (sessão `platform`), Postgres/Drizzle.

**Pesquisa feita (Pushcut):** A API pública do Pushcut é simples e documentada em `pushcut.io/webapi` e `pushcut.io/support/notifications`:
- O usuário gera uma **API Key** dentro do app Pushcut (Account view → "Add API Key") — essa chave é o único dado sensível que a nossa plataforma precisa pedir/guardar.
- Envio de notificação: `POST https://api.pushcut.io/v1/notifications/{notificationName}` com header `API-Key: <chave>` e `Content-Type: application/json`, corpo `{ "title": "...", "text": "..." }` (aceita campos extras como `actions`, mas não precisamos pro escopo inicial).
- `{notificationName}` é o nome de uma notificação PRÉ-CRIADA pelo usuário dentro do app Pushcut (ele define nome, som, ações lá). Isso significa que a nossa plataforma não cria notificações "do nada" — o usuário tem que ter uma notificação chamada, por convenção, algo fixo tipo `"LaranjaPay"` já criada no app dele antes de configurar a integração aqui. **Confirmar esse nome fixo com o dono antes da Task 1** (ou tornar configurável: campo extra "nome da notificação no Pushcut" nas configs, com default `"LaranjaPay"`).
- Sem rate limit documentado publicamente relevante pro nosso volume (poucas notificações por usuário por dia).

## Global Constraints

- Mesmas dos planos anteriores (vitest com PG real, migrations manuais via script one-off — ver nota atualizada em memória sobre o migrator quebrado por drift, ir direto pro SQL bruto —, deploy contínuo por task).
- **Pushcut API key é dado sensível do usuário** (chave dele, não nossa) — guardar com o mesmo cuidado de outros secrets de terceiro já armazenados no schema (ex.: `link_assets`/tokens de API apps — conferir se há um padrão de criptografia em repouso já usado, tipo `encryptSigningKey`/`decryptSigningKey` de `src/lib/api-signature.ts`, e reaproveitar em vez de guardar em texto plano).
- Falha de disparo externo (Pushcut fora do ar, WhatsApp desconectado) NUNCA pode quebrar o fluxo principal (pagamento, KYC, etc.) — sempre fire-and-forget com `.catch(console.error)`, igual o padrão já usado pros emails em `kyc.ts`.
- Não reenviar em loop/retry agressivo — uma tentativa, loga falha, segue a vida (não é um sistema de fila confiável tipo o de broadcast; é notificação best-effort).

---

### Task 1: Schema + configurações do usuário

**Files:**
- Create: `migrations/00XX_notification_channels.sql`
- Create: `src/db/schema/notification-channels.ts`
- Modify: `src/routes/app.config.seguranca.tsx` (ou nova sub-página `app.config.notificacoes.tsx`, a decidir por tamanho da UI) — seção nova: toggle "WhatsApp pra eventos de conta" + campo "Pushcut API Key" + checklist de eventos disponíveis (PIX gerado, PIX pago, PIX enviado, venda Telegram, venda WhatsApp, KYC aprovado/reprovado)

```sql
CREATE TABLE IF NOT EXISTS "notification_channels" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id"),
  "whatsapp_enabled" boolean NOT NULL DEFAULT false,
  "pushcut_api_key_encrypted" text,
  "pushcut_notification_name" text NOT NULL DEFAULT 'LaranjaPay',
  "pushcut_events" text[] NOT NULL DEFAULT '{}',
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
```

- [ ] **Step 1:** Migration + schema. Confirmar padrão de criptografia em repouso pra `pushcut_api_key_encrypted` (ver Global Constraints).
- [ ] **Step 2:** Server functions `atualizarNotificationChannelsFn`/`obterNotificationChannelsFn` (auth normal de usuário).
- [ ] **Step 3:** UI de configuração (toggle + campo de API key + checklist de eventos).
- [ ] **Step 4:** Testes service (grava/lê preferências, key nunca retorna em texto plano pro client). Suite + typecheck + deploy.

### Task 2: Serviço Pushcut

**Files:**
- Create: `src/services/pushcut.ts` — `sendPushcutNotification(apiKey, notificationName, { title, text })`
- Create: `src/services/pushcut.test.ts`

- [ ] **Step 1:** Teste: chamada monta a URL/headers/body corretos (mock fetch), trata erro HTTP sem lançar (fire-and-forget, loga e retorna).
- [ ] **Step 2:** Implementar. Suite + typecheck.

### Task 3: Fan-out central em `criarNotificacao`

**Files:**
- Modify: `src/services/notificacoes.ts` (`criarNotificacao` passa a chamar `dispatchExternalNotification` depois de gravar a notificação in-app)
- Create: `src/services/notification-dispatch.ts` — `dispatchExternalNotification(db, userId, { tipo, titulo, mensagem })`: busca `notification_channels` do usuário; se WhatsApp habilitado e `tipo` é evento de conta → manda WhatsApp (reusar `sendWhatsappMessage`-like helper, sessão `platform`); se Pushcut configurado e `tipo` está em `pushcut_events` → chama `sendPushcutNotification`.
- Modify: `src/db/schema/notification-channels.ts` se precisar de índice por tipo.

**Regras:** disparo é fire-and-forget (`.catch(console.error)`), nunca bloqueia nem falha o `criarNotificacao` original. `tipo` precisa ser um enum fechado (não string livre) pra bater com a lista de eventos que a UI oferece — definir esse enum num arquivo compartilhado (`src/lib/notification-events.ts`) usado tanto pela UI (Task 1) quanto pelos call sites (Task 4).

- [ ] **Step 1:** Teste: `criarNotificacao` com usuário configurado dispara Pushcut/WhatsApp corretos; usuário sem config nenhuma não dispara nada (não quebra); evento não habilitado não dispara.
- [ ] **Step 2:** Implementar. Suite + typecheck + deploy.

### Task 4: Cobrir os eventos pedidos que ainda não chamam `criarNotificacao`

**Files:** a confirmar exatamente ao ler o código (lista abaixo é o mapa levantado nesta sessão, pode ter mudado):
- `src/services/cobranca.ts` (ou onde `criarCobranca`/`gerarPix` vive) — evento "PIX gerado" (cobrança criada) provavelmente não dispara notificação hoje, só o pagamento (`pix_recebido`). Adicionar `tipo: 'pix_gerado'`.
- `src/services/flow-runtime.ts` (funil de vendas Telegram/WhatsApp) — ponto onde uma venda é confirmada/paga dentro de um funil. Ler o arquivo pra achar o handler exato (procurar por `handleFunnelEvent`/pagamento confirmado no runtime) e adicionar `criarNotificacao` com `tipo: 'venda_telegram'` ou `'venda_whatsapp'` conforme o canal do bot que originou a venda (`src/db/schema` de bots/funis deve ter um campo de canal).
- `src/services/kyc.ts` — já chama `criarNotificacao` pros eventos de KYC; conferir se falta o caso "conta suspensa" (`users.status = 'suspended'`) em algum outro service e adicionar lá também.

- [ ] **Step 1:** Mapear com grep todos os pontos reais onde cada evento pedido acontece (não confiar cegamente nesta lista — ela foi levantada por leitura parcial do código, não é garantia).
- [ ] **Step 2:** Adicionar `criarNotificacao` nos pontos que faltam, com `tipo` do enum de `notification-events.ts`.
- [ ] **Step 3:** Teste por evento (cobrança criada → notificação tipo certo; venda no funil → idem). Suite + deploy.

### Task 5: WhatsApp de eventos de conta

**Files:**
- Modify: `src/services/notification-dispatch.ts` (implementação real do envio WhatsApp, hoje só estrutura na Task 3)

**Fluxo:** reusa a sessão `platform` (não a `admin-broadcast` do Plano 2b — aquela é só pra disparos em massa manuais do admin; esta é notificação automática 1:1 por evento real do próprio usuário). Mensagem simples de texto (sem imagem), ex.: "Sua verificação de identidade foi aprovada! Acesse sua conta em [link]."

- [ ] **Step 1:** Teste: eventos de conta (kyc_aprovado/kyc_rejeitado/conta_suspensa) com WhatsApp habilitado geram chamada correta pro EC2 (mock).
- [ ] **Step 2:** Implementar + textos das mensagens por tipo de evento. Suite + deploy.

### Task 6: Verificação final

- [ ] Configurar Pushcut de verdade (dono cria a notificação "LaranjaPay" no app iOS, gera API key, cola nas configs) → gerar um PIX de teste → confirma notificação chegando no iPhone.
- [ ] Mesma verificação pro WhatsApp de evento de conta (usar uma conta de teste em estado pendente de KYC, aprovar/reprovar, confirmar mensagem chegando).
- [ ] Confirmar que falha do Pushcut/WhatsApp (ex.: API key inválida) não quebra o fluxo principal (pagamento continua confirmando normal mesmo se a notificação falhar).
- [ ] Atualizar `2026-07-02-plano6-master-orquestracao.md`, movendo este plano da "Fila de ideias" pra tabela de execução (ou marcando concluído), com data + resumo.
