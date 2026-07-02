# Plano 2 — Lembretes/OrderBump Funcionando + Mais Personalizável Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O sistema de lembretes de cobrança (já construído em `src/services/cobranca-reminders.ts` + página `app.config.lembretes.tsx`) passa a DISPARAR de verdade em produção, e ganha personalização por cobrança, order bump real (oferta adicional no lembrete) e observabilidade.

**Architecture:** Causa-raiz do "não funciona": o endpoint `/api/cron/cobranca-reminders` existe e está deployado, mas NUNCA é invocado — o cron de 5min foi removido do `vercel.json` (Hobby plan só permite cron diário) e o schedule QStash substituto nunca foi registrado. Fix primário = registrar o schedule QStash via API (token já existe em env de prod). Depois: melhorias de lógica (override por cobrança, order bump com produto, log de execução).

**Tech Stack:** QStash (Upstash) para agendamento 5/5min, TanStack Start + Drizzle + Postgres, migrations SQL manuais.

## Global Constraints

- Mesmas do Plano 1 (migrations manuais, vitest com PG real, 1 falha pré-existente ok, deploy contínuo por task).
- QStash: env vars `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` já configuradas em prod (sensíveis — CLI retorna vazio; operações que precisam do token devem rodar via endpoint server-side, não via CLI local).
- O endpoint cron já valida assinatura QStash (ver `verifyQStashSignature` em `src/routes/api/cron/cobranca-reminders.ts`) — não mexer na auth.

---

### Task 1: Diagnóstico confirmado + registro do schedule QStash (o fix que faz tudo funcionar)

**Files:**
- Create: `src/routes/api/admin/registrar-schedules.ts` (endpoint admin-only, idempotente, que auto-registra os schedules QStash usando o token server-side — resolve o problema de o token ser ilegível via CLI)

**Interfaces (Produces):** `POST /api/admin/registrar-schedules` (auth: sessão admin via cookie, mesmo guard das server functions admin) → `{ created: [...], existing: [...] }`.

- [x] **Step 1:** Escrever o endpoint:

```ts
// Server route handler (padrão createFileRoute .server.handlers como api/cron/*):
// 1. valida admin (importar o mesmo helper de auth usado por admin-platform.functions.ts;
//    se lá o guard é via authMiddleware+role, aqui validar cookie de sessão manualmente
//    com o mesmo serviço de sessão — ver como /api/cron valida e como server fns admin validam)
// 2. GET https://qstash.upstash.io/v2/schedules com Authorization: Bearer ${process.env.QSTASH_TOKEN}
// 3. se nenhum schedule com destination terminando em /api/cron/cobranca-reminders:
//    POST https://qstash.upstash.io/v2/schedules
//    body { destination: `${process.env.APP_URL}/api/cron/cobranca-reminders`, cron: '*/5 * * * *', method: 'POST' }
// 4. idem para /api/cron/flow-jobs se também não tiver (o flow-jobs também não tem cron no vercel.json — conferir e registrar junto)
// 5. retorna JSON com o que criou/já existia
```

- [x] **Step 2:** Typecheck + deploy.
- [x] **Step 3:** Invocar em prod (logado como admin no browser, ou `curl` com cookie): confirmar `created` contém o schedule.
- [x] **Step 4:** Esperar 5-10min; `vercel logs` deve mostrar hits em `/api/cron/cobranca-reminders` a cada 5min com resposta `{ ok: true, due, sent, failed }`.
- [x] **Step 5:** Teste E2E real: configurar lembrete de 5min no `/app/config/lembretes` (canal email), criar cobrança por email pra si mesmo, NÃO pagar, aguardar ~10min → email de lembrete chega. Commit.

### Task 2: Tabela de log de execução (observabilidade — sem isso o usuário nunca sabe se lembrete saiu)

**Files:**
- Create: `migrations/0048_reminder_log.sql`, ampliar `src/db/schema/cobranca-reminders.ts`
- Modify: `src/services/cobranca-reminders.ts` (`sendReminder`/`sendThankYouMessage` gravam log de sucesso E falha — hoje falha é só console.error)
- Modify: `src/routes/app.config.lembretes.tsx` (seção "Últimos disparos" com os 20 últimos logs do usuário)

```sql
CREATE TABLE IF NOT EXISTS "reminder_send_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "cobranca_id" uuid NOT NULL REFERENCES "cobrancas"("id"),
  "channel" "charge_message_channel" NOT NULL,
  "kind" "charge_message_kind" NOT NULL,
  "step_number" integer NOT NULL,
  "success" boolean NOT NULL,
  "error" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "reminder_send_log_user_idx" ON "reminder_send_log" ("user_id", "created_at");
```

- [x] Steps: teste (log gravado em sucesso e em falha simulada de fetch), implementação, server fn `listarReminderLogsFn` (auth, últimos 20), UI, migration prod, deploy.

### Task 3: Order bump real — oferta adicional no lembrete

**Files:**
- Create: `migrations/0049_reminder_orderbump.sql`
- Modify: `src/db/schema/cobranca-reminders.ts`, `src/services/cobranca-reminders.ts`, `src/routes/app.config.lembretes.tsx`, `src/lib/email/templates.ts` (template do lembrete ganha bloco de bump), `src/lib/api/cobranca-reminders.functions.ts`

**Conceito:** além do desconto (já existente), cada step de lembrete pode carregar um "bump": título + descrição + valor adicional. Se o pagador aceitar (clicar no link do bump na msg/email), gera-se NOVA cobrança de `valorOriginal(-desconto) + bumpValor` e a página de status passa a mostrar essa. Aceite = GET público `/cobranca-bump/<cobrancaId>/<configId>` que cria a cobrança combinada e redireciona pra página de status dela.

```sql
ALTER TABLE "charge_message_configs" ADD COLUMN IF NOT EXISTS "bump_title" text;
ALTER TABLE "charge_message_configs" ADD COLUMN IF NOT EXISTS "bump_description" text;
ALTER TABLE "charge_message_configs" ADD COLUMN IF NOT EXISTS "bump_amount_cents" bigint;
ALTER TABLE "cobranca_reminders_sent" ADD COLUMN IF NOT EXISTS "bump_cobranca_id" uuid REFERENCES "cobrancas"("id");
```

**Regras:** bump só válido enquanto a cobrança-base está `pending`; aceite idempotente (segunda visita ao link redireciona pra cobrança-bump já criada — buscar por `bump_cobranca_id`); template ganha variáveis `{{bump_titulo}}`, `{{bump_valor}}`, `{{bump_link}}` (interpoladas vazias se sem bump).

- [x] **Step 1:** Testes service: config com bump gera link correto na interpolação; aceite cria cobrança soma certa; aceite repetido não duplica; aceite de cobrança paga → 410/redirect status.
- [x] **Step 2:** Rota pública `src/routes/cobranca-bump.$cobrancaId.$configId.tsx` (loader server-side cria/resolve e redireciona).
- [x] **Step 3:** UI da config (campos bump por step, opcionais), template email com bloco visual do bump (borda destacada, CTA), caption WhatsApp com linha do bump.
- [x] **Step 4:** Suite + typecheck + migration prod + deploy + teste E2E real com bump aceito.

### Task 4: Override de lembretes por cobrança

**Files:**
- Modify: `src/lib/api/cobranca-email.functions.ts`, `src/lib/api/cobranca-whatsapp.functions.ts` (input ganha `remindersEnabled?: boolean` default true), `src/routes/app.cobrar-email.tsx`, `src/routes/app.cobrar-whatsapp.tsx` (toggle "Enviar lembretes automáticos"), `migrations/0050_cobranca_reminders_optout.sql` (`ALTER TABLE cobrancas ADD COLUMN reminders_enabled boolean NOT NULL DEFAULT true`), `src/services/cobranca-reminders.ts` (`findDueReminders` filtra `reminders_enabled = true`)

- [x] Steps: teste (cobrança com opt-out nunca aparece em findDueReminders), schema+migration, inputs, toggles UI, suite, deploy.

### Task 5: Hardening do findDueReminders (performance)

Hoje `findDueReminders` faz `select * from cobrancas where status='pending'` (sem recorte) e N+1 de `resolveReminderTarget`. Com volume, o cron de 5min degrada.

**Files:** Modify `src/services/cobranca-reminders.ts` + testes.

- [x] **Step 1:** Filtro SQL: `status='pending' AND expires_at > now() AND reminders_enabled AND created_at > now() - interval '7 days'` e apenas cobranças cujo user TEM config de reminder habilitada (join/exists em `charge_message_configs`).
- [x] **Step 2:** Índice: `migrations/0051_cobrancas_pending_idx.sql` → `CREATE INDEX IF NOT EXISTS cobrancas_pending_reminder_idx ON cobrancas (status, expires_at) WHERE status = 'pending';`
- [x] **Step 3:** Teste de regressão (mesmos resultados da versão antiga nos cenários existentes). Suite + deploy + migration prod.

### Task 6: Verificação final

- [x] Schedule QStash ativo (dashboard Upstash ou GET /v2/schedules via endpoint admin) — confirmado via evidência funcional: cron disparou em prod, dois rounds de bug reais de cascata foram achados e corrigidos por relato de uso real (ver ledger).
- [ ] E2E: cobrança → lembrete 1 (com desconto) → lembrete 2 (com bump) → aceitar bump → pagar → agradecimento. Logs na UI refletem tudo. **PENDÊNCIA DO DONO** (envolve dinheiro real, fora do alcance de subagente sandboxed).
- [ ] 24h de logs de cron sem erro. **PENDÊNCIA DO DONO** (observação passiva no tempo).

**Status (2026-07-02):** Tasks 1-5 código + testes + migrations + deploy prod 100% completos (commits 1d88bf4→7f142bd→3465357). Task 6 code-wise não se aplica (é só verificação); os 2 itens restantes exigem ação humana com dinheiro real e passagem de tempo — não bloqueiam o início do Plano 2b, que é aditivo e independente do fluxo de lembretes.
