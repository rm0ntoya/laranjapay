# LaranjaPay Public API + API Key Management — Design Spec

**Data:** 2026-06-17

---

## Visão Geral

Sistema de API pública para LaranjaPay, compatível com BSPay. Usuários da BSPay substituem a URL base e as credenciais; o código deles funciona sem mudanças. Cobre:

1. **Gestão de aplicativos** (CRUD via dashboard) — registrar apps, definir permissões, obter credenciais, gerenciar IP whitelist e webhook URL por app
2. **API pública REST** — endpoints compatíveis com BSPay v2 (BRL PIX apenas; crypto ignorado)
3. **Delivery de webhooks** — entrega assíncrona com retry exponencial, assinada via HMAC-SHA256

Criptomoedas, MXN, conversão, internal transfer e disputes/chargebacks estão fora do escopo por ora.

---

## 1. Gestão de Aplicativos (Dashboard)

### Rota: `/app/api`
Lista todos os apps do usuário. Botão "Novo aplicativo" → modal de criação.

### Rota: `/app/api/$appId`
Detalhe do app:
- Ver/editar nome
- Permissões (checkboxes)
- IP whitelist (lista + adicionar/remover)
- Webhook URL (campo de texto)
- Exibir `app_id` (client_id)
- Botão "Rolar credenciais" — regenera `client_secret` e exibe UMA VEZ
- Botão "Desativar / Reativar" app

### Credenciais exibidas ao usuário
- `app_id` (= `client_id`) — sempre visível
- `client_secret` — exibido **uma única vez** na criação (e na rolagem)
- `signing_key` — chave separada para assinar cashouts; exibida uma vez na criação

### Permissões disponíveis
| Scope | O que permite |
|---|---|
| `cashin` | Criar cobrança PIX |
| `cashout` | Enviar PIX (requer IP whitelist preenchida) |
| `balance` | Consultar saldo |
| `transactions` | Listar transações e consultar por ID/external_id |
| `profile` | Ver dados do perfil |

---

## 2. Banco de Dados

### Novas tabelas

```sql
-- Aplicativos registrados
CREATE TABLE api_apps (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id),
  name            text NOT NULL,
  client_id       text NOT NULL UNIQUE,   -- 32-char hex, gerado
  secret_hash     text NOT NULL,           -- bcrypt(client_secret, 12)
  signing_key_hash text NOT NULL,          -- bcrypt(signing_key, 12) - para cashout
  scopes          text[] NOT NULL DEFAULT '{}',
  webhook_url     text,                    -- URL destino de eventos
  ip_whitelist    text[] NOT NULL DEFAULT '{}',  -- CIDRs/IPs; vazio = qualquer IP
  active          boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Tokens OAuth emitidos
CREATE TABLE api_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id      uuid NOT NULL REFERENCES api_apps(id),
  token_hash  text NOT NULL UNIQUE,   -- sha256 hex do token bruto
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Nonces para replay protection (cashout)
CREATE TABLE api_nonces (
  nonce       text PRIMARY KEY,
  app_id      uuid NOT NULL REFERENCES api_apps(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Fila de webhooks a entregar
CREATE TABLE webhook_deliveries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id          uuid NOT NULL REFERENCES api_apps(id),
  event           text NOT NULL,          -- "cashin.confirmed", "cashout.failed" etc.
  payload         jsonb NOT NULL,
  target_url      text NOT NULL,
  attempts        integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  delivered_at    timestamptz,
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
```

Índices:
- `api_apps(user_id)`
- `api_tokens(app_id, expires_at)`
- `api_nonces(created_at)` — para cleanup periódico
- `webhook_deliveries(next_attempt_at) WHERE delivered_at IS NULL`
- `webhook_deliveries(app_id)`

---

## 3. Endpoints da API Pública

Base URL: `https://api.laranajapay.com.br/v2` (em dev: `/api/v2`)

### 3.1 OAuth Token
`POST /v2/oauth/token`

**Auth:** `Authorization: Basic base64(client_id:client_secret)`

**Body:** `grant_type=client_credentials` (form-urlencoded)

**Response 200:**
```json
{
  "access_token": "eyJ...",
  "expires_in": 3600,
  "meta": {
    "request_id": "uuid",
    "timestamp": "2026-06-17T12:00:00Z"
  }
}
```

Token = JWT assinado com `APP_JWT_SECRET` ou opaque random (32 bytes hex). Armazenado como `sha256(token)` em `api_tokens`. TTL: 3600s.

### 3.2 Cash-in (criar cobrança PIX)
`POST /v2/transactions/cashin`

**Auth:** Bearer token. Scope: `cashin`.

**Request body:**
```json
{
  "amount": 50.00,
  "currency": "BRL",
  "external_id": "pedido_001",
  "postback_url": "https://seusite.com/webhook",
  "payer": {
    "name": "João Silva",
    "document": "123.456.789-00",
    "email": "joao@email.com"
  }
}
```

`postback_url` é ignorado silenciosamente (usamos o webhook_url cadastrado no app). Mantemos o campo para compatibilidade com código BSPay existente.

**Response 200:**
```json
{
  "success": true,
  "transaction_id": "uuid",
  "external_id": "pedido_001",
  "currency": "BRL",
  "amount": 50.00,
  "fee": 2.25,
  "payment_method": "pix",
  "payment_info": {
    "qrcode": "00020126...",
    "expiration": 1800,
    "expires_at": "2026-06-17T12:30:00Z"
  },
  "status": "pending",
  "postback_url": null,
  "created_at": "2026-06-17T12:00:00Z",
  "request_id": "uuid",
  "timestamp": "2026-06-17T12:00:00Z"
}
```

Internamente chama `criarCobranca()` do service existente. `external_id` é salvo em `cobrancas.idempotency_key` — mesmo external_id retorna a mesma cobrança (idempotente).

### 3.3 Cash-out (enviar PIX)
`POST /v2/transactions/cashout`

**Auth:** Bearer token. Scope: `cashout`. **IP whitelist enforced.**

**Headers adicionais obrigatórios:**
- `X-Signature: HMAC-SHA256("{timestamp}.{nonce}.{rawBody}", signing_key)` hex
- `X-Timestamp: unix_seconds` (±5 min)
- `X-Nonce: uuid-v4` (único por app dentro de 10 min)

**Request body:**
```json
{
  "external_id": "saque_001",
  "amount": 100.00,
  "currency": "BRL",
  "key": "joao@email.com",
  "key_type": "email",
  "name": "João Silva",
  "description": "Pagamento fornecedor"
}
```

**Response 202:**
```json
{
  "success": true,
  "data": {
    "transaction_id": "uuid",
    "external_id": "saque_001",
    "currency": "BRL",
    "amount": 100.00,
    "fee": 1.50,
    "status": "pending",
    "created_at": "2026-06-17T12:00:00Z"
  },
  "message": "PENDING",
  "request_id": "uuid",
  "timestamp": "2026-06-17T12:00:00Z"
}
```

Internamente chama `criarEnvio()` sem `securityKey` (cashout via API não exige PIN de usuário — a assinatura HMAC + IP whitelist substituem essa camada). A operação precisa do campo `security_key` no service — precisamos de uma variante "api mode" que pula a verificação de PIN.

### 3.4 Listar transações
`POST /v2/account/transactions/list`

**Auth:** Bearer token. Scope: `transactions`.

**Body (todos opcionais):**
```json
{
  "page": 1,
  "page_size": 50,
  "status": "confirmed",
  "type": "cashin",
  "from_date": "2026-06-01",
  "to_date": "2026-06-17",
  "transaction_id": "uuid",
  "external_id": "pedido_001"
}
```

**Response 200:**
```json
{
  "success": true,
  "data": [{ "transaction_id": "...", "external_id": "...", "amount": 50.00, "fee": 2.25, "status": "confirmed", "type": "cashin", "currency": "BRL", "created_at": "..." }],
  "pagination": {
    "page": 1,
    "page_size": 50,
    "count": 10,
    "total": 10,
    "total_pages": 1,
    "has_next": false,
    "has_prev": false
  },
  "request_id": "uuid",
  "timestamp": "2026-06-17T12:00:00Z"
}
```

### 3.5 Saldo
`GET /v2/balance`

**Auth:** Bearer token. Scope: `balance`.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "available": 2847.30,
    "pending": 95.00,
    "currency": "BRL"
  },
  "request_id": "uuid",
  "timestamp": "2026-06-17T12:00:00Z"
}
```

### 3.6 Perfil
`GET /v2/profile`

**Auth:** Bearer token. Scope: `profile`.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "name": "Ana Beatriz",
    "document": "***.***.123-45",
    "email": "ana@email.com",
    "status": "active",
    "kyc_status": "approved"
  },
  "request_id": "uuid",
  "timestamp": "2026-06-17T12:00:00Z"
}
```

---

## 4. Formato de Erro (compatível BSPay)

Todos os erros retornam JSON:
```json
{
  "success": false,
  "error": "INSUFFICIENT_FUNDS",
  "message": "Saldo insuficiente.",
  "details": { "available": 50.00, "required": 100.00 },
  "request_id": "uuid",
  "timestamp": "2026-06-17T12:00:00Z"
}
```

Mapeamento de códigos:
| Código | HTTP | Quando |
|---|---|---|
| `UNAUTHORIZED` | 401 | Token inválido/expirado |
| `FORBIDDEN` | 403 | Scope insuficiente ou IP não permitido |
| `MISSING_REQUIRED_FIELD` | 400 | Campo obrigatório ausente |
| `INVALID_AMOUNT` | 422 | Valor inválido |
| `INVALID_CURRENCY` | 422 | Moeda não suportada |
| `INVALID_PIX_KEY` | 422 | Chave PIX inválida |
| `INSUFFICIENT_FUNDS` | 422 | Saldo insuficiente |
| `DUPLICATE_EXTERNAL_ID` | 409 | external_id já usado |
| `MISSING_SIGNATURE` | 401 | Headers HMAC ausentes |
| `INVALID_SIGNATURE` | 401 | HMAC inválido |
| `INVALID_TIMESTAMP` | 401 | Timestamp fora de ±5 min |
| `REPLAY_DETECTED` | 401 | Nonce já visto |
| `ACCOUNT_UNDER_REVIEW` | 403 | KYC pendente |
| `BELOW_MIN_LIMIT` | 409 | Abaixo do mínimo |
| `EXCEEDS_MAX_LIMIT` | 409 | Acima do limite diário |

---

## 5. Sistema de Webhooks

### Eventos disparados por nós
| Evento | Quando |
|---|---|
| `cashin.confirmed` | Cobrança PIX confirmada (BSPay notifica nós → nós notificamos o app) |
| `cashin.expired` | QR code expirou sem pagamento |
| `cashout.confirmed` | PIX enviado com sucesso |
| `cashout.failed` | PIX falhou (estorno automático) |

### Payload enviado ao merchant
```json
{
  "event": "cashin.confirmed",
  "timestamp": "2026-06-17T12:00:00Z",
  "transaction_id": "uuid",
  "data": {
    "transaction_id": "uuid",
    "external_id": "pedido_001",
    "amount": 50.00,
    "fee": 2.25,
    "currency": "BRL",
    "status": "paid",
    "confirmed_at": "2026-06-17T12:05:00Z"
  }
}
```

### Headers enviados
- `Content-Type: application/json`
- `X-Webhook-Event: cashin.confirmed`
- `X-Webhook-Id: uuid` (delivery ID — para idempotência do lado do merchant)
- `X-Webhook-Timestamp: unix_seconds`
- `X-Webhook-Signature: HMAC-SHA256(rawBody, app.webhook_signing_secret)`

`webhook_signing_secret` é derivado de `signing_key` do app (mesmo segredo, merchant já tem).

### Retry policy
| Tentativa | Delay |
|---|---|
| 1 | imediato |
| 2 | +1s |
| 3 | +5s |
| 4 | +30s |
| 5 | +120s |
| 6 | +600s (final) |

Delivery: worker que roda via `setInterval` ou Vercel Cron a cada 30s. Busca deliveries onde `delivered_at IS NULL AND next_attempt_at <= now() AND attempts < 6`.

---

## 6. Estrutura de Arquivos

```
src/
  db/schema/
    api-apps.ts          -- tabelas api_apps, api_tokens, api_nonces
    webhook-deliveries.ts -- tabela webhook_deliveries

  lib/
    api-auth.ts          -- verifyBearerToken(), getAppFromBasicAuth(), resolveToken()
    api-signature.ts     -- verifyHmacSignature(), generateSigningKey()
    api-response.ts      -- helpers apiSuccess(), apiError() com request_id+timestamp
    webhook-delivery.ts  -- enqueueWebhook(), deliverPendingWebhooks()

  services/
    api-apps.ts          -- CRUD de apps (criar, listar, rolar credenciais, ativar)
    api-cashin.ts        -- handleApiCashin() — wrapper sobre criarCobranca()
    api-cashout.ts       -- handleApiCashout() — wrapper sobre criarEnvio() em "api mode"
    api-transactions.ts  -- listApiTransactions()

  routes/
    api/
      v2/
        oauth.token.ts                     -- POST /api/v2/oauth/token
        transactions.cashin.ts             -- POST /api/v2/transactions/cashin
        transactions.cashout.ts            -- POST /api/v2/transactions/cashout
        account.transactions.list.ts       -- POST /api/v2/account/transactions/list
        balance.ts                         -- GET /api/v2/balance
        profile.ts                         -- GET /api/v2/profile

    app.api.tsx                            -- página lista apps
    app.api.$appId.tsx                     -- página detalhe app

migrations/
  0011_api_keys.sql
```

---

## 7. Segurança

- `client_secret` gerado como 32 bytes hex (256 bits entropia). Armazenado como `bcrypt(secret, 12)`. Exibido ao usuário apenas uma vez.
- `signing_key` gerado como 32 bytes hex separado. Também mostrado uma vez. Usado para HMAC em cashouts.
- Bearer tokens: 32 bytes hex opacos. Armazenados como `sha256(token)` em `api_tokens`. TTL 3600s.
- Nonces: `(nonce, app_id)` inserted; se já existir → `REPLAY_DETECTED`. Cleanup de nonces > 10 min via Vercel Cron.
- IP whitelist: se `ip_whitelist` não estiver vazia, cashout só aceita IPs da lista. Extraímos IP do header `x-forwarded-for` (Vercel injeta).
- Rate limiting via contagem de tokens emitidos (5 falhas de auth → app bloqueado por 5 min). Implementado com contador em `api_apps.failed_auth_attempts` + `auth_blocked_until`.

---

## 8. Dashboard UI (componentes)

- `AppCard` — card resumo (nome, app_id truncado, scopes, status)
- `CreateAppDialog` — modal: nome, permissões, webhook URL, IP whitelist
- `CredentialsRevealDialog` — exibe client_secret e signing_key UMA VEZ com aviso
- `AppDetailPage` — edita settings, lista deliveries recentes, botão rolar credenciais

---

## 9. Fora do Escopo (por ora)

- Criptomoedas
- MXN / SPEI
- Internal transfers / conversions
- Chargebacks / MED
- Página de documentação pública da API (spec separado)
- Rate limiting de chamadas de API (além do auth blocking)
