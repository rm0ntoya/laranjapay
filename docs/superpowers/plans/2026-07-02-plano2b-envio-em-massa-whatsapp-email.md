# Plano 2b — Envio em Massa (WhatsApp + Email) pra Base de Usuários Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin ganha, no painel admin, uma ferramenta de broadcast pra TODOS os usuários cadastrados na LaranjaPay (merchants da plataforma — não os pagadores/clientes de cada merchant): envio em massa por WhatsApp (foto + legenda) e por email (HTML/CSS customizável). Cadastro passa a coletar telefone (campo `users.whatsapp`, já existe na coluna mas nunca foi exposto no formulário); usuários antigos sem telefone recebem um prompt não-bloqueante pra completar depois.

**Architecture:** Reaproveita a infra multi-sessão do Plano 1 (Baileys no EC2) com uma sessão DEDICADA `admin-broadcast` — separada da sessão `platform` usada como fallback de cobrança, pra não arriscar a mesma número levar ban do WhatsApp por volume de disparo em massa E quebrar cobranças ao mesmo tempo. Envio em massa (WhatsApp e email) processa em LOTE via cron (mesmo padrão de `flow-jobs.ts`/`cobranca-reminders.ts`: um job por destinatário, processado em batches com throttle), nunca síncrono numa única request — evita timeout de rota E reduz risco de ban por rajada.

**Tech Stack:** Baileys (EC2, sessão dedicada), QStash cron (mesmo schedule de 5min já registrado no Plano 2), Postgres/Drizzle, SMTP existente (`src/lib/email/send.ts`).

## Global Constraints

- Mesmas do Plano 1/2 (migrations manuais via script `scripts/run-migration-NNNN.mjs`, nunca `npx drizzle-kit`; vitest com PG real; deploy contínuo por task).
- **Nunca enviar em massa de forma síncrona numa request HTTP.** Sempre via fila processada pelo cron (throttle mínimo: 1 mensagem a cada 2-3s no WhatsApp — Meta bane números com padrão de disparo tipo spam; mesmo cuidado, mais frouxo, no email pro limite do provedor SMTP).
- `users.whatsapp` já existe na tabela (coluna vestigial, nunca usada em nenhuma rota/UI hoje — confirmado via grep, zero referências fora do schema). Reaproveitar essa coluna, não criar uma nova.
- Broadcast é pra USUÁRIOS DA PLATAFORMA (tabela `users`), não pros contatos/pagadores de cada merchant — não confundir com o sistema de lembretes do Plano 2, que é por-merchant.
- LGPD: broadcast tem que respeitar opt-out. Sem isso, não é feature — é risco jurídico + risco de ban do WhatsApp/provedor de email por denúncia de spam.

---

### Task 1: Coleta de telefone no cadastro + prompt pra usuários antigos

**Files:**
- Modify: `src/routes/auth.tsx` (formulário de cadastro — adicionar campo WhatsApp, já aceito pelo backend em `signupFn` mas nunca exposto na UI)
- Modify: `src/routes/app.config.seguranca.tsx` (página onde fullName/ramoAtuacao já são editados — adicionar campo whatsapp aqui também, pra quem quer preencher depois)
- Create: componente de banner leve (ex: `src/components/app/WhatsappPromptBanner.tsx`) mostrado no dashboard (`app.index.tsx` ou layout `AppShell`) quando `user.whatsapp` é null — "Adicione seu WhatsApp pra receber novidades e usar recursos futuros", com link direto pra `app.config.seguranca`. Dismissível (localStorage, não bloqueia).

- [x] **Step 1:** Adicionar campo WhatsApp (opcional, com máscara de telefone BR) no formulário de `auth.tsx`. `signupFn` já aceita `whatsapp` — só falta o input na UI.
- [x] **Step 2:** Adicionar edição de `whatsapp` em `app.config.seguranca.tsx` (server function de update de perfil já deve existir — reusar, adicionar o campo no schema de input se faltar).
- [x] **Step 3:** Banner de prompt não-bloqueante pra usuários com `whatsapp IS NULL`. Sem popup modal, sem bloqueio de navegação — só um aviso dispensável.
- [x] **Step 4:** Teste manual: cadastro novo preenchendo telefone → aparece na tabela `users`. Conta antiga sem telefone → banner aparece, some após dismiss ou após preencher. Typecheck + deploy.

### Task 2: Sessão WhatsApp dedicada pro broadcast (aba de QR code no admin)

**Files:**
- Create: `src/routes/api/admin/broadcast-whatsapp.qr.ts` (proxy autenticado admin, espelha `api/user-whatsapp.qr.ts` do Plano 1 mas gated por `adminMiddleware`, sessionId fixo `admin-broadcast`)
- Create: `src/lib/api/admin-broadcast.functions.ts` — `iniciarSessaoBroadcastFn`, `statusSessaoBroadcastFn`, `desconectarSessaoBroadcastFn` (mesma forma de `user-whatsapp.ts` do Plano 1, mas admin-only e com sessionId fixo em vez de `u-<userId>`)
- Create: `src/routes/admin.envio-em-massa.tsx` — página admin nova, com abas "WhatsApp" (conectar via QR, igual UX de `app.config.whatsapp.tsx`) e "Email" (task 4), e sub-aba "Novo disparo" pra cada canal
- Modify: NAV do admin (onde `admin.taxas-whatsapp` está registrado) — adicionar "Envio em Massa"

**Interfaces (Produces):** sessão Baileys `admin-broadcast` no EC2 (reusa `POST /sessions`, `GET /sessions/:id/qr`, `GET /sessions/:id/status`, `DELETE /sessions/:id` do serviço já existente — nenhuma mudança no EC2 necessária, é só mais uma sessão no Map já suportado).

- [x] **Step 1:** Server functions (padrão `adminMiddleware`, espelhar `user-whatsapp.ts` trocando `u-<userId>` por `admin-broadcast` fixo).
- [x] **Step 2:** Rota de proxy do QR (padrão de `api/user-whatsapp.qr.ts`, trocando auth de usuário por admin).
- [x] **Step 3:** UI: aba WhatsApp em `/admin/envio-em-massa` — desconectado mostra botão conectar + QR (mesma UX de `app.config.whatsapp.tsx`), conectado mostra número + desconectar.
- [x] **Step 4:** Teste manual: escanear com um número de teste (NÃO usar número pessoal principal — risco de ban se o teste de broadcast for malfeito). Typecheck + deploy.

### Task 3: Broadcast WhatsApp (foto + legenda, envio em massa pra todos usuários com telefone)

**Files:**
- Create: `migrations/00XX_broadcasts.sql` (número real a confirmar no momento da execução — conferir o último usado)
- Create: `src/db/schema/broadcasts.ts`
- Create: `src/services/broadcast-whatsapp.ts`
- Create: `src/routes/api/cron/broadcast-whatsapp.ts` (processado pelo mesmo QStash schedule de 5min — ou um novo schedule dedicado, se o volume justificar cadência diferente)
- Modify: `src/routes/admin.envio-em-massa.tsx` (form de novo disparo: upload de foto via `link-asset.ts` existente + textarea de legenda + botão "Disparar pra N usuários" com confirmação)

```sql
CREATE TABLE IF NOT EXISTS "whatsapp_broadcasts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "image_asset_id" uuid NOT NULL REFERENCES "link_assets"("id"),
  "caption" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued', -- queued | sending | done | cancelled
  "total_targets" integer NOT NULL DEFAULT 0,
  "sent_count" integer NOT NULL DEFAULT 0,
  "failed_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "finished_at" timestamp with time zone
);
CREATE TABLE IF NOT EXISTS "whatsapp_broadcast_recipients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "broadcast_id" uuid NOT NULL REFERENCES "whatsapp_broadcasts"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "status" text NOT NULL DEFAULT 'pending', -- pending | sent | failed | skipped_optout
  "error" text,
  "sent_at" timestamp with time zone,
  UNIQUE("broadcast_id", "user_id")
);
CREATE INDEX IF NOT EXISTS "whatsapp_broadcast_recipients_pending_idx"
  ON "whatsapp_broadcast_recipients" ("broadcast_id", "status");
```

**Fluxo:**
1. Admin cria broadcast (upload foto + legenda) → cria linha em `whatsapp_broadcasts` (status `queued`) + uma linha em `whatsapp_broadcast_recipients` por usuário com `whatsapp IS NOT NULL AND opted_out_whatsapp = false` (ver Task 5 pro campo de opt-out).
2. Cron (`/api/cron/broadcast-whatsapp`, chamado a cada 5min pelo mesmo schedule QStash) processa um LOTE pequeno por tick (ex: 20 destinatários `pending` por invocação, com um `await sleep` de ~2-3s entre cada envio dentro do lote) — nunca o broadcast inteiro de uma vez. Isso limita a explosão de rajada e mantém cada invocação do cron dentro do timeout de função da Vercel.
3. Cada envio usa a sessão `admin-broadcast` (`sessionId` fixo), envia a imagem (`imageUrl` resolvido via rota pública de asset, análoga ao QR code de cobrança) + legenda como `caption`.
4. Atualiza `sent_count`/`failed_count` no broadcast; quando não sobra nenhum `pending`, marca `status = done`, grava `finished_at`.

- [x] **Step 1:** Migration + schema.
- [x] **Step 2:** `criarBroadcastWhatsappFn` (admin, cria broadcast + popula recipients a partir da query de usuários elegíveis).
- [x] **Step 3:** `processarLoteBroadcastWhatsapp` (service) + rota de cron que a invoca, com o throttle descrito acima.
- [x] **Step 4:** UI: form de novo disparo + tela de progresso (X/Y enviados, Z falhas, polling a cada alguns segundos enquanto `status != done`).
- [ ] **Step 5:** Teste com 2-3 contas de teste (não a base real) antes de liberar geral — confirmar throttle, confirmar imagem+legenda chegam corretas, confirmar contadores batem. Migration prod + deploy.

### Task 4: Broadcast Email (HTML/CSS customizável, envio em massa pra todos usuários)

**Files:**
- Create: schema (`email_broadcasts` + `email_broadcast_recipients`, mesmo padrão da Task 3) na mesma migration ou numa seguinte
- Create: `src/services/broadcast-email.ts`
- Create: `src/routes/api/cron/broadcast-email.ts`
- Modify: `src/routes/admin.envio-em-massa.tsx` (aba Email: campo assunto + textarea de HTML cru + preview ao vivo num `<iframe sandbox>` — sem editor WYSIWYG, escopo simples de "cola teu HTML/CSS aqui e vê como fica")

```sql
CREATE TABLE IF NOT EXISTS "email_broadcasts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "subject" text NOT NULL,
  "html_body" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued',
  "total_targets" integer NOT NULL DEFAULT 0,
  "sent_count" integer NOT NULL DEFAULT 0,
  "failed_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "finished_at" timestamp with time zone
);
CREATE TABLE IF NOT EXISTS "email_broadcast_recipients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "broadcast_id" uuid NOT NULL REFERENCES "email_broadcasts"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "status" text NOT NULL DEFAULT 'pending',
  "error" text,
  "sent_at" timestamp with time zone,
  UNIQUE("broadcast_id", "user_id")
);
```

**Fluxo:** idêntico à Task 3 (fila + cron em lote), trocando o canal — usa `deliver()` de `src/lib/email/send.ts` com o HTML customizado do admin. Rodapé do email SEMPRE injeta o link de descadastro (Task 5) — não é opcional, mesmo que o admin esqueça de colocar no HTML.

- [x] **Step 1:** Migration + schema.
- [x] **Step 2:** `criarBroadcastEmailFn` (admin) + preview endpoint (renderiza o HTML pro iframe sem mandar nada).
- [x] **Step 3:** `processarLoteBroadcastEmail` + rota de cron. Injeta automaticamente o link de descadastro no rodapé (template wrapper, não deixa o admin remover).
- [x] **Step 4:** UI: form com preview live + tela de progresso.
- [ ] **Step 5:** Teste com contas de teste. Migration prod + deploy.

### Task 5: Opt-out (LGPD) — obrigatório antes de liberar broadcast geral

**Files:**
- Create: `migrations/00XX_broadcast_optout.sql` (`ALTER TABLE users ADD COLUMN opted_out_whatsapp boolean NOT NULL DEFAULT false; ALTER TABLE users ADD COLUMN opted_out_email boolean NOT NULL DEFAULT false;`)
- Create: `src/routes/unsubscribe.$token.tsx` (rota pública, sem auth — link do rodapé do email leva aqui, um clique desativa `opted_out_email`)
- Modify: `src/routes/app.config.seguranca.tsx` (toggle "receber comunicados da LaranjaPay" pros dois canais)
- Modify: `src/services/broadcast-whatsapp.ts` / `broadcast-email.ts` (query de elegíveis já filtra por opt-out — feito na Task 3/4, aqui só garante que o toggle manual também é respeitado)

**Token de descadastro:** HMAC determinístico a partir de `userId + secret` (sem tabela nova de tokens — mesmo padrão simples usado em outros links de ação única do projeto, conferir se já existe um helper de assinatura reutilizável antes de criar um novo).

- [x] **Step 1:** Migration com as duas colunas de opt-out.
- [x] **Step 2:** Rota pública de descadastro (idempotente, sem exigir login).
- [x] **Step 3:** Toggle no perfil (`app.config.seguranca.tsx`).
- [x] **Step 4:** Confirmar que a query de recipients elegíveis (Task 3/4) já exclui quem opted-out — teste automatizado cobrindo isso.
- [x] **Step 5:** Migration prod + deploy.

### Task 6: Verificação final E2E

- [x] Broadcast WhatsApp real — confirmado em prod (2026-07-02): disparo pra base completa (21 usuários), throttle/batch de 5min funcionando, imagem+legenda entregues, contadores batendo (8/21 sent na primeira janela). Bug real encontrado no caminho (upload de foto >1MB falhava silenciosamente por Toaster nunca montado) e corrigido (commit f0e1579).
- [ ] Broadcast Email real — ainda não testado pelo dono. **PENDÊNCIA DO DONO.**
- [ ] Opt-out testado nos dois canais — código+testes prontos (Task 5), mas fluxo real (clicar no link de descadastro de um email de verdade) ainda não exercitado. **PENDÊNCIA DO DONO.**
- [x] Disparo real pra base completa (WhatsApp) — já aconteceu, ver acima. Ordem do plano (email antes de whatsapp) não foi seguida à risca porque o teste começou pelo WhatsApp; sem problema, já validado.
- [ ] Atualizar `2026-07-02-plano6-master-orquestracao.md` marcando este plano como ✅ com data + resumo. — feito agora, mas com os 2 itens acima como pendência.
