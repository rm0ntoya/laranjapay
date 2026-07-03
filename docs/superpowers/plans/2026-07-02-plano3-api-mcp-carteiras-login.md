# Plano 3 — API v2 (carteiras + docs + login) e MCP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API pública v2 ganha seleção de carteira (onlyup="PIX Principal" / ggpix="PIX Plus") em cash-in, cash-out e saldo; documentação completa; MCP atualizado; e um endpoint de login primário (email+senha → tokens) que será a base do app mobile (Plano 4).

**Architecture:** A infra interna já suporta multi-carteira (`getPixProvider(wallet)`, saldo por carteira em `contas.saldo_onlyup_cents`/`saldo_ggpix_cents`, fees por carteira via `resolveFeeConfig(db, userId, wallet)`), mas a API pública ainda expõe carteira única. Mapa atual confirmado: `POST /api/v2/transactions/cashin` (sem wallet, delega `handleApiCashin(db, pix, input)`), `POST /api/v2/transactions/cashout` (sem wallet, `handleApiCashout`), `GET /api/v2/balance` (só saldo unificado), `GET /api/v2/profile`, `POST /api/v2/account/transactions/list`, `POST /api/v2/oauth/token` (client_credentials para apps de API). Auth: `verifyBearerToken` + `requireScope` (`src/lib/api-auth.ts`); cashout adiciona IP whitelist + HMAC (`x-signature`/`x-timestamp`/`x-nonce`). Docs atuais em `src/lib/api-docs/*.ts` renderizadas em `/docs` e servidas ao MCP (`mcp.laranja.site`, ferramentas `list_endpoints`/`get_endpoint`/`get_error_codes`/`get_security_guide`/`get_best_practices`).

**Tech Stack:** TanStack Start server routes, Zod, Drizzle, JWT (jose ou jsonwebtoken — verificar qual o repo já usa pra tokens de API e reutilizar), bcrypt/argon2 existente do login web.

## Global Constraints

- Compatibilidade retroativa TOTAL: `wallet` é sempre opcional com default `onlyup`; nenhum contrato existente muda shape sem manter os campos antigos.
- Convenção de resposta: `{ success, ..., request_id, timestamp }` via `apiSuccess`/`apiError`/`accepted` de `src/lib/api-response.ts`.
- Mesmas constraints de migrations/testes/deploy dos planos anteriores.
- Cashout via API respeita saldo POR CARTEIRA (já garantido por `debitCashOut` exigir `provider` — implementado; a API só precisa passar o wallet certo).

---

### Task 1: `wallet` no cash-in da API

**Files:**
- Modify: `src/routes/api/v2/transactions/cashin.ts`, `src/services/api-cashin.ts`, `src/services/api-cashin.test.ts` (se não existir, criar)

**Mudanças exatas:**
1. Rota: aceitar `body.wallet` (`'onlyup'|'ggpix'`, inválido → `apiError('INVALID_WALLET', 'wallet deve ser onlyup ou ggpix.', 422)`), resolver `getPixProvider(wallet)` em vez de importar `pix` fixo, ecoar `wallet` na resposta.
2. Service `handleApiCashin`: ganha `wallet` no input; usar `resolveFeeConfig(db, userId, wallet)` (hoje chama sem wallet — fee da carteira errada quando ggpix); gravar `provider: wallet` na cobrança (campo já existe em `cobrancas.provider`).
3. Idempotência por `external_id` continua por app (independente de wallet).

- [x] **Step 1:** Teste: cashin com `wallet:'ggpix'` grava `provider='ggpix'` e usa fee da ggpix (setar `setWalletFeeConfig(db,'ggpix',...)` distinto no teste e assertar `taxaCents`).
- [x] **Step 2:** Implementar. Suite + typecheck. Commit + deploy.

### Task 2: `wallet` no cash-out da API

**Files:**
- Modify: `src/routes/api/v2/transactions/cashout.ts`, `src/services/api-cashout.ts`, `src/services/api-cashout.test.ts`

**Mudanças:** idem Task 1 (rota valida `wallet` opcional default onlyup; `handleApiCashout` já recebe `pix` e já passa `provider: pix.providerName` pro `debitCashOut` e `resolveFeeConfig` com `pix.providerName` — conferir e cobrir com teste; a rota é quem hoje passa `pix` hardcoded). Erro de saldo insuficiente NA CARTEIRA retorna o `INSUFFICIENT_FUNDS` existente (mensagem já diz "saldo insuficiente"; melhorar mensagem: incluir wallet no message).

- [x] **Step 1:** Teste: user com saldo só na ggpix; cashout `wallet:'onlyup'` → INSUFFICIENT_FUNDS; `wallet:'ggpix'` → 202.
- [x] **Step 2:** Implementar + suite + deploy.

### Task 3: Saldo por carteira na API

**Files:**
- Modify: `src/routes/api/v2/balance.ts`

**Resposta nova (retrocompatível):**
```json
{
  "success": true,
  "available": 123.45,          // total — mantém
  "pending": 0,                  // mantém
  "currency": "BRL",
  "wallets": {
    "onlyup": { "label": "PIX Principal", "available": 100.00 },
    "ggpix":  { "label": "PIX Plus",      "available": 23.45 }
  },
  "request_id": "...", "timestamp": "..."
}
```
Fonte: `getSaldoPorCarteira(db, userId)` de `src/services/ledger.ts` (já existe).

- [x] Teste rota (ou service já coberto — teste mínimo de shape), implementar, deploy.

### Task 4: Endpoint de login primário (base do app — Plano 4)

**Files:**
- Create: `src/routes/api/v2/auth/login.ts`, `src/routes/api/v2/auth/refresh.ts`, `src/routes/api/v2/auth/logout.ts`, `src/services/mobile-auth.ts`, `src/services/mobile-auth.test.ts`, `migrations/0052_mobile_refresh_tokens.sql`
- Ler primeiro: como o login web valida senha (procurar `passwordHash`/bcrypt em `src/lib/api/auth.functions.ts` ou `src/services/auth*`) e REUTILIZAR o mesmo verificador; como 2FA está implementado (`migrations/0025_two_factor.sql` existe — login da API deve respeitar 2FA).

**Contrato:**
```
POST /api/v2/auth/login    { email, password, twoFactorCode? }
  → 200 { success, access_token (JWT 15min), refresh_token (opaco 30d), user: { id, email, fullName, username } }
  → 401 INVALID_CREDENTIALS | 401 TWO_FACTOR_REQUIRED (quando user tem 2FA e code ausente/errado)
  → 423 ACCOUNT_SUSPENDED (users.status !== 'active')
POST /api/v2/auth/refresh  { refresh_token } → novo par (rotação: refresh antigo invalidado)
POST /api/v2/auth/logout   { refresh_token } → revoga
```

**Schema:**
```sql
CREATE TABLE IF NOT EXISTS "mobile_refresh_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "token_hash" text NOT NULL UNIQUE,        -- sha256 do token; nunca guardar plano
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "device_info" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "mobile_refresh_tokens_user_idx" ON "mobile_refresh_tokens" ("user_id");
```

**JWT:** assinar com env nova `MOBILE_JWT_SECRET` (gerar via `openssl rand -hex 32`, `vercel env add`); claims `{ sub: userId, typ: 'mobile', exp }`. Criar middleware `mobileAuthMiddleware` em `src/lib/api-auth.ts` (ou arquivo novo `src/lib/mobile-auth-middleware.ts`) que valida esse JWT — endpoints do app usarão `Authorization: Bearer <access_token>` nos MESMOS endpoints v2 (cashin/cashout/balance/etc.): estender `verifyBearerToken` para aceitar ambos (token de API app OU JWT mobile), mapeando JWT mobile para um contexto `{ userId, scopes: ALL }` — cashout via mobile fica ISENTO de HMAC/IP-whitelist mas EXIGE `securityKey` (PIN de 6 dígitos) no body, validado via `verifySecurityKey` (mesmo serviço do envio web). Rate limit login: máx 5 tentativas/15min por email (tabela nova? não — usar contagem em `mobile_refresh_tokens`? não serve; usar tabela `login_attempts` simples na mesma migration: email + created_at, index, contagem por janela).

- [x] **Step 1:** Testes service: login ok, senha errada, 2FA, refresh rotaciona, refresh revogado falha, rate limit.
- [x] **Step 2:** Implementar service + rotas + middleware híbrido.
- [x] **Step 3:** Estender `verifyBearerToken` com teste garantindo que tokens de API existentes continuam funcionando idênticos.
- [x] **Step 4:** Suite + typecheck + migration prod + env var prod + deploy. Smoke: `curl POST /api/v2/auth/login` com user de teste real.

### Task 5: Documentação completa da API

**Files:**
- Modify: `src/lib/api-docs/endpoints.ts` (todos os endpoints com wallet + auth/login/refresh/logout documentados: params, exemplos de request/response reais, códigos de erro), `src/lib/api-docs/errors.ts` (INVALID_WALLET, INVALID_CREDENTIALS, TWO_FACTOR_REQUIRED, ACCOUNT_SUSPENDED, RATE_LIMITED), `src/lib/api-docs/best-practices.ts` (seção "Escolhendo a carteira" explicando Principal vs Plus, fees distintos, saldos separados), `src/lib/api-docs/security.ts` (seção mobile auth: JWT curto + refresh rotation + PIN em cashout)
- Test: os `*.test.ts` correspondentes em `src/lib/api-docs/` (padrão já existente — atualizar snapshots/asserts)

- [x] **Step 1:** Ler os 4 arquivos e seus testes pra entender o shape exato dos objetos de doc.
- [x] **Step 2:** Escrever docs de TODOS os endpoints v2 (inclusive os que já existiam sem doc completa: profile, transactions/list, oauth/token) com exemplo curl completo cada.
- [x] **Step 3:** Conferir renderização em `/docs` no dev. Suite + deploy.

### Task 6: MCP atualizado

**Files:**
- Localizar handler MCP: `src/routes/mcp.tsx` (rota `/mcp`, host `mcp.laranja.site` via rewrite no vercel.json) — ler para achar onde as tools consomem `src/lib/api-docs/*`.
- Modify: adicionar tool nova `get_wallets` (retorna as duas carteiras, labels, como escolher) e garantir que `list_endpoints`/`get_endpoint` já refletem automaticamente as docs novas (se leem de `endpoints.ts`, Task 5 já cobre — validar).

- [x] **Step 1:** Ler o handler, mapear tools.
- [x] **Step 2:** Tool `get_wallets` + testes se o padrão tiver.
- [x] **Step 3:** Testar MCP em prod via `curl` JSON-RPC (`tools/list`, `tools/call get_endpoint`). Deploy.

### Task 7: Verificação final

- [x] Login mobile em prod (2026-07-03, conta de teste criada e removida na hora): login→access+refresh, balance com JWT mobile→403 correto, refresh rotaciona (token antigo→REFRESH_INVALID), logout→refresh pós-logout→REFRESH_INVALID. Cadeia inteira confirmada real em prod.
- [ ] **PENDÊNCIA DO DONO:** cashin ggpix real (QR gerado, cobrança com provider ggpix) e cashout com wallet + saldo isolado — precisa de app de API real (client_id/secret) e toca provedor de pagamento de verdade; já coberto por teste automatizado real-Postgres nas Tasks 1/2, mas não testado ao vivo em prod com dinheiro real.
- [x] `/docs` público navegável e completo (conferido ao vivo, conteúdo novo presente); MCP responde tools (conferido ao vivo via curl JSON-RPC: 6 tools, get_wallets correto, get_endpoint auth_login retorna dados reais).
