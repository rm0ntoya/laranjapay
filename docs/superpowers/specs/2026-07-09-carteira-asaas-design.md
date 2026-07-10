# Carteira 3 (Asaas) + Toggle global de carteiras — Design

> **Status:** aprovado em brainstorm (2026-07-09). Escopo: adapter Asaas como terceira carteira PIX (cash-in + cash-out), sistema de customers com dedupe, modo "Cliente Fixo", e toggle admin global pra ativar/desativar qualquer uma das 3 carteiras.

## 1. Contexto e objetivo

O LaranjaPay tem duas carteiras PIX: OnlyUp (`principal` na API pública) e GGPix (`secundaria`). Este design adiciona a **Asaas** como terceira carteira (`terciaria` na API pública), com uma particularidade: a Asaas exige um **customer** (cliente cadastrado) pra criar qualquer cobrança. O design resolve isso com um sistema de resolução/dedupe de customers, mais um modo "Cliente Fixo" onde o customer é o próprio usuário LaranjaPay.

Além disso, o admin ganha controle global pra ativar/desativar qualquer carteira: desativada, ela some do seletor da dashboard e é rejeitada pela API v2.

## 2. Decisões de arquitetura (resumo)

| Decisão | Escolha |
|---|---|
| Toggle de carteiras | 3 carteiras, global (platform_settings), padrão kycEnabled |
| Cliente Fixo | Toggle admin global; payer informado sempre vence; Cliente Fixo é fallback |
| Escopo Asaas | PixProvider completo: cash-in + cash-out + saldo + decode |
| Dedupe de customer | Cache local (`asaas_customers`) + buscar-antes-de-criar (abordagem A) |
| Nome público API v2 | `terciaria` |
| Egress | Direto (Asaas não tem whitelist de IP; sem proxy Squid) |

## 3. API Asaas — fatos relevantes (verificados via MCP + docs oficiais)

- **Auth**: header `access_token: $ASAAS_API_KEY`. Base URLs: prod `https://api.asaas.com/v3`, sandbox `https://api-sandbox.asaas.com/v3`.
- **Customers** (`POST /v3/customers`): obrigatórios só `name` + `cpfCnpj`. Opcionais relevantes: `email`, `mobilePhone`, `groupName`, `externalReference`, `notificationDisabled`.
- **Busca** (`GET /v3/customers`): filtros `cpfCnpj`, `email`, `groupName`, `externalReference` — base do dedupe.
- **Cobrança PIX**: `POST /v3/payments` com `billingType: "PIX"`, `customer` (id), `value` (reais, decimal), `dueDate`, `externalReference`. Depois `GET /v3/payments/{id}/pixQrCode` → `payload` (copia-e-cola) + `encodedImage`.
- **Transferência PIX (cash-out)**: `POST /v3/transfers` com `operationType: "PIX"`, `pixAddressKey`, `pixAddressKeyType`, `value`. Status final vem por webhook.
- **Saldo**: `GET /v3/finance/balance`.
- **Decode**: `POST /v3/pix/qrCodes/decode`.
- **Webhooks**: eventos `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `TRANSFER_DONE`, `TRANSFER_FAILED` (entre outros); a Asaas envia com header `asaas-access-token` configurável pra verificação.
- **Erros**: `{ "errors": [{ "code", "description" }] }`.
- `notificationDisabled: true` em todos os customers que criarmos — a Asaas não deve mandar email/SMS pros pagadores; quem se comunica com o pagador é o LaranjaPay.

## 4. Modelo de dados

### 4.1 `platform_settings` (colunas novas)

```
wallet_onlyup_enabled     boolean NOT NULL DEFAULT true
wallet_ggpix_enabled      boolean NOT NULL DEFAULT true
wallet_asaas_enabled      boolean NOT NULL DEFAULT false   -- nasce OFF até configurar API key
asaas_cliente_fixo_enabled boolean NOT NULL DEFAULT true
```

### 4.2 `users` (coluna nova)

```
asaas_customer_id  text NULL   -- id do customer do próprio usuário na Asaas (cus_...)
```

### 4.3 Tabela nova `asaas_customers` (cache de pagadores)

```
id                 uuid PK default random
owner_user_id      uuid NOT NULL REFERENCES users(id)   -- usuário LaranjaPay dono da cobrança
cpf_cnpj           text NOT NULL                         -- normalizado: só dígitos
asaas_customer_id  text NOT NULL                         -- cus_...
name               text NOT NULL
email              text NULL
created_at         timestamptz NOT NULL DEFAULT now()
UNIQUE (owner_user_id, cpf_cnpj)
```

### 4.4 Enum de carteira

`'onlyup' | 'ggpix'` vira `'onlyup' | 'ggpix' | 'asaas'` em:
- `src/lib/payments/types.ts` (`PixProvider.providerName`)
- zod enums em `cobranca.functions.ts`, `envio.functions.ts` e demais call sites
- `fees` (já é `text` por carteira — `'asaas'` entra sem migration de schema, só seed de config default)
- colunas `provider` de `cobrancas`/`transacoes` (já são `text` — sem migration)

## 5. Toggle de carteiras (admin, global)

### 5.1 Comportamento

- **Fonte de verdade**: `platform_settings`. Server function `getActiveWalletsFn` retorna lista de carteiras ativas (com labels e mínimos) — usada pela UI.
- **UI (dashboard)**: seletor de carteira em Receber e Enviar renderiza só as ativas. Só 1 ativa → seletor vira label fixo. Zero ativas → tela mostra aviso "recebimentos temporariamente indisponíveis" (estado degradado, não crash).
- **Servidor**: toda entrada de criação (server functions da dashboard, `/api/v2/transactions/cashin`, `/api/v2/transactions/cashout`, `/api/v2/cobranca/*`, links de pagamento, funis) valida a carteira contra `platform_settings` **antes** de processar. Recusa com `WALLET_DISABLED`.
- **Não retroativo**: cobrança/saque criado antes do toggle continua vivo — webhooks processam, status atualizam, extrato mostra. Toggle bloqueia só criação nova.

### 5.2 API v2

- `wallet: 'principal' | 'secundaria' | 'terciaria'` (mapeando onlyup/ggpix/asaas).
- Carteira desativada → `422 WALLET_DISABLED` `"Esta carteira está temporariamente indisponível."`
- Valor inválido → `422 INVALID_WALLET` (mensagem atualizada pra incluir `terciaria`).

### 5.3 Admin UI

Card "Carteiras" na tela de configurações do admin (junto do toggle de KYC): 3 switches (OnlyUp, GGPix, Asaas) + switch "Cliente Fixo (Asaas)" + descrição curta de cada um. Server function `updateWalletSettingsFn` (admin-only) persiste.

## 6. Adapter Asaas (`src/lib/payments/asaas/`)

Mesma estrutura de onlyup/ggpix: `real.ts` + `mock.ts`, construídos em `instance.ts`. Sem `ASAAS_API_KEY` → mock (padrão do repo).

### 6.1 Env vars

```
ASAAS_API_KEY        # chave da conta LaranjaPay na Asaas
ASAAS_BASE_URL       # default https://api.asaas.com/v3 (sandbox: https://api-sandbox.asaas.com/v3)
ASAAS_WEBHOOK_TOKEN  # segmento da URL do webhook + valor esperado no header asaas-access-token
```

### 6.2 PixProvider

| Método | Implementação |
|---|---|
| `cashIn` | `POST /v3/payments` (billingType PIX, customer = `input.asaasCustomerId`, value = amountCents/100, dueDate = hoje, externalReference = externalId, description) → `GET /v3/payments/{id}/pixQrCode` → `{ providerRef: pay_..., copyPaste: payload, gatewayFeeCents: null }` |
| `cashOut` | `POST /v3/transfers` (operationType PIX, pixAddressKey, pixAddressKeyType, value, description) → `{ providerRef: tra_..., status: 'pending' }` (status final via webhook) |
| `getBalance` | `GET /v3/finance/balance` → `balance` em reais → centavos |
| `decode` | `POST /v3/pix/qrCodes/decode` → mapeia beneficiário/valor/chave |
| `getTransaction` | prefixo do providerRef decide: `pay_` → `GET /v3/payments/{id}`; `tra_` → `GET /v3/transfers/{id}` |

**Mudança na porta** (`types.ts`): `CashInInput` ganha campo opcional `asaasCustomerId?: string`. OnlyUp/GGPix ignoram. O serviço de cobrança resolve o customer ANTES de chamar `cashIn` (o adapter não conhece o banco).

**PixKeyType**: Asaas usa `CPF | CNPJ | EMAIL | PHONE | EVP` — mapeia 1:1 da porta (COPIAECOLA no cash-out segue o mesmo tratamento das outras carteiras).

### 6.3 Módulo de customers (`src/lib/payments/asaas/customers.ts`)

Funções usadas pelos serviços (não fazem parte da porta `PixProvider`):

- `createCustomer(payer, groupName, externalReference?)` → `POST /v3/customers` com `notificationDisabled: true`
- `findCustomer({ cpfCnpj?, groupName?, externalReference? })` → `GET /v3/customers` (primeiro resultado não-deletado)

### 6.4 Tradução de erros

Resposta de erro Asaas (`errors[].description`) vira `DomainError` com mensagem legível; código HTTP 401 da Asaas → erro operacional logado como `[asaas] API key inválida` (sem vazar a chave). Timeout/5xx → retry não automático (mesma política das outras carteiras: falha e usuário tenta de novo).

## 7. Resolução de customer (dedupe) e Cliente Fixo

### 7.1 Serviço `ensureAsaasCustomer(db, ownerUserId, payer)` — abordagem A

```
payer = { name, cpfCnpj (normalizado só dígitos), email?, phone? }

1. SELECT asaas_customers WHERE owner_user_id = X AND cpf_cnpj = Y
   → hit: retorna asaas_customer_id  (caminho quente, zero chamada Asaas)
2. miss: GET /v3/customers?cpfCnpj=Y&groupName=<username do dono>
   → achou: INSERT no cache (ON CONFLICT DO NOTHING) e retorna
3. nada: POST /v3/customers { name, cpfCnpj, email?, mobilePhone?, groupName: <username>, notificationDisabled: true }
   → INSERT no cache (ON CONFLICT DO NOTHING) e retorna
```

- **Grupo por usuário**: `groupName` = `users.username` (unique no nosso banco). Isola os pagadores de cada usuário LaranjaPay dentro da conta Asaas.
- **Corrida**: duas cobranças simultâneas pro mesmo pagador novo podem criar 2 customers na Asaas; o `ON CONFLICT DO NOTHING` + re-select garante que só 1 fica referenciado no cache. Inofensivo (customer órfão na Asaas não custa nada).
- **Username null**: usuário sem username definido usa fallback `groupName: "user-<id-curto>"`.

### 7.2 Customer do próprio usuário (Cliente Fixo)

- **No signup**: após criar a conta, chama `createCustomer({ name, cpfCnpj: cpf do usuário, email }, "ClienteLaranjaPay", externalReference: user.id)` e grava `users.asaas_customer_id`. **Não bloqueia o signup**: falha da Asaas → loga `[asaas] signup customer falhou` e segue com a coluna null.
- **Backfill lazy**: na primeira cobrança Asaas que precisar do Cliente Fixo com `asaas_customer_id` null (usuários antigos ou signup que falhou): busca por `externalReference: user.id` → não achou? cria → grava a coluna → segue a cobrança. Sem script manual de backfill.
- **Carteira Asaas desativada no signup**: cria o customer mesmo assim se `ASAAS_API_KEY` existir (custo zero, evita backfill em massa quando ativar). Sem API key → pula silenciosamente.

### 7.3 Regra de decisão na cobrança Asaas

```
payer informado (qualquer campo presente)?
├── sim → valida completo (name + cpfCnpj presentes?)
│         ├── incompleto → 422 ASAAS_PAYER_INCOMPLETE
│         └── completo  → ensureAsaasCustomer(owner, payer) → cobra com esse id
└── não → Cliente Fixo habilitado (asaas_cliente_fixo_enabled)?
          ├── sim → usa users.asaas_customer_id (com backfill lazy) → cobra
          └── não → 422 ASAAS_PAYER_REQUIRED
```

**Payer informado sempre vence** — mesmo com Cliente Fixo ON. Cliente Fixo é o fallback pra quando não veio payer. Unifica dashboard e API com uma regra só.

### 7.4 Mensagens de erro (API v2)

- `ASAAS_PAYER_INCOMPLETE` (422): "Dados do pagador incompletos: ao informar qualquer dado do cliente, envie também os campos obrigatórios name e cpf_cnpj."
- `ASAAS_PAYER_REQUIRED` (422): "Esta carteira exige os dados do pagador: envie name e cpf_cnpj (email e phone opcionais)."

### 7.5 Payer na API v2 (`/api/v2/transactions/cashin` e `/api/v2/cobranca/*`)

Body ganha objeto opcional `payer`:

```json
{ "amount": 100.0, "wallet": "terciaria",
  "payer": { "name": "Fulano", "cpf_cnpj": "12345678909", "email": "f@x.com", "phone": "47999999999" } }
```

- `payer` só é aceito com `wallet: "terciaria"` — nas outras carteiras, presença de `payer` → `422 INVALID_WALLET_FOR_PAYER` (evita expectativa falsa de que OnlyUp/GGPix usariam esses dados).
- Na dashboard (Receber), quando a carteira selecionada é Asaas e Cliente Fixo está OFF, o formulário mostra os 4 campos (2 obrigatórios). Cliente Fixo ON → sem campos extras (mas se o produto quiser expor "cobrar cliente específico" depois, a API já suporta).

## 8. Webhook (`/api/webhook/asaas/{token}`)

Padrão dos existentes (`ggpix.$token.ts`, `onlyup.$token.ts`):

1. Valida `{token}` do path == `ASAAS_WEBHOOK_TOKEN` **e** header `asaas-access-token` == mesmo valor. Falhou → 403.
2. Parse do evento; extrai `event` e `payment`/`transfer`.
3. `PAYMENT_RECEIVED` / `PAYMENT_CONFIRMED` → localiza cobrança por `providerRef` (`payment.id`) → mesmo pipeline de liquidação das outras carteiras (credita saldo, taxa, notifica, dispara webhooks do usuário). Primeiro dos dois eventos que chegar liquida; o segundo é ignorado pela idempotência.
4. `TRANSFER_DONE` / `TRANSFER_FAILED` / `TRANSFER_CANCELLED` → atualiza transação de cash-out (paid/failed + failureReason).
5. **Idempotência**: `providerEventId` = `id` do evento Asaas (`evt_...`); PK existente em `transacoes.provider_event_id` já deduplica. Retorna 200 sempre que o evento for reconhecido (a Asaas pausa a fila de webhooks em caso de erros repetidos — nunca retornar 5xx por evento desconhecido; logar e 200).
6. Eventos não mapeados → log + 200.

## 9. Taxas e mínimos

- `fees` por `(user_id, wallet)` já existe — `'asaas'` entra como terceira carteira. Admin-taxas ganha a coluna/aba Asaas. Default global de taxa Asaas definido na tela admin (mesmo mecanismo das outras).
- `WALLET_MIN_CENTS['asaas'] = 500` (R$ 5,00) — ajustável depois.
- `gatewayFeeCents`: a criação da cobrança não retorna a taxa do gateway; se o webhook de pagamento trouxer valor líquido (`netValue`), o handler preenche na liquidação (paridade com o que as outras carteiras fazem quando têm o dado).

## 10. Fluxos fim-a-fim

### 10.1 Receber (dashboard), Cliente Fixo ON

1. Usuário seleciona Asaas (visível pois `wallet_asaas_enabled`), digita valor.
2. Server function valida toggle + mínimo + resolve Cliente Fixo (backfill lazy se preciso).
3. `cashIn` no adapter → QR + copia-e-cola na tela (mesma UX das outras).
4. Pagou → webhook liquida → saldo credita.

### 10.2 API v2, Cliente Fixo OFF, pagador novo

1. `POST /api/v2/transactions/cashin` com `wallet: "terciaria"` + `payer` completo.
2. Valida toggle, escopo, payer completo.
3. `ensureAsaasCustomer`: cache miss → GET miss → POST cria no grupo `rmontoya` → cache.
4. Cobrança criada com o customer id; response igual às outras carteiras (+ nada de novo no shape).

### 10.3 API v2, payer parcial

`payer: { "name": "Fulano" }` sem cpf_cnpj → `422 ASAAS_PAYER_INCOMPLETE`. Nenhuma chamada à Asaas.

### 10.4 Saque via Asaas

1. Enviar (dashboard) ou `/api/v2/transactions/cashout` com carteira Asaas ativa.
2. `decode` (se copia-e-cola) → `cashOut` → `POST /v3/transfers` → pending.
3. `TRANSFER_DONE`/`FAILED` via webhook fecha o ciclo.

## 11. Testes

| Área | Casos |
|---|---|
| Adapter real (fetch mockado) | cashIn 2-etapas (payment + pixQrCode), cashOut, getBalance, decode, getTransaction por prefixo, tradução de erro Asaas, 401 |
| `ensureAsaasCustomer` | hit no cache; miss+achou na Asaas; miss+criou; corrida (insert conflitante); username null (fallback de grupo) |
| Validação payer | completo; parcial (só name / só cpf) → INCOMPLETE; ausente + Cliente Fixo ON → usa fixo; ausente + OFF → REQUIRED; payer em wallet não-Asaas → INVALID_WALLET_FOR_PAYER |
| Cliente Fixo | signup cria customer + grava coluna; signup com Asaas fora do ar não bloqueia; backfill lazy na primeira cobrança |
| Toggle | server function rejeita carteira OFF; API v2 → WALLET_DISABLED; getActiveWalletsFn reflete settings; cobrança antiga continua liquidando com carteira OFF |
| Webhook | PAYMENT_RECEIVED liquida; evento duplicado idempotente; token/header errado → 403; evento desconhecido → 200 + log; TRANSFER_DONE/FAILED |
| Mock adapter | fluxo dev sem chave funciona ponta a ponta |

Testes de DB seguem o padrão do repo (`ensureMigrated`/`truncateAll`; lembrar `setKycEnabled(true)` onde aplicável — e settings de carteira explícitos pós-truncate).

## 12. Fora de escopo

- Boleto/cartão da Asaas (só PIX).
- Split, assinaturas, notas fiscais Asaas.
- Tesouraria cripto via Asaas (continua GGPix).
- UI de listagem/gestão dos customers Asaas na dashboard.
- Backfill em massa proativo de customers (lazy resolve).
