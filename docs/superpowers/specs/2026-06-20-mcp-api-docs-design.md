# MCP Server para Documentação da API LaranjaPay — Design

## Objetivo

Servidor MCP remoto, hospedado em `mcp.laranja.site`, instalável em qualquer cliente MCP (Claude, etc), que ensina um LLM a usar a API pública da LaranjaPay corretamente: endpoints, request/response, erros, segurança (HMAC, nonce, IP whitelist), e boas práticas (idempotência, retry de webhook). Substitui a necessidade de o LLM ler `docs.tsx` ou adivinhar — fonte de verdade é o código real, não a spec antiga (que já diverge: scopes reais são `pix.receive`/`pix.send`/`balance.read`/`profile.read`/`transactions.read`, não os nomes da spec de 2026-06-17).

## Arquitetura

- Rota nova `src/routes/mcp.ts` no app TanStack Start existente (mesmo monorepo, mesmo deploy Vercel). Usa `@modelcontextprotocol/sdk@1.29.0`, transporte Streamable HTTP (`StreamableHTTPServerTransport`), handler `POST`/`GET` via `server.handlers` (mesmo padrão de `src/routes/api/v2/*.ts`).
- `vercel.json` ganha rewrite de host: `mcp.laranja.site` → rota `/mcp` (mesmo padrão do redirect existente de `api.laranja.site` → `/docs`).
- Sem autenticação. Documentação é leitura pública, nada sensível exposto.
- Conteúdo vive em módulo novo `src/lib/api-docs/`, dados estruturados em TS (não JSX, não reaproveita `docs.tsx`). Risco aceito: pode dessincronizar da página humana com o tempo — fora de escopo corrigir agora.

## Conteúdo (fonte de verdade = código, verificado nesta sessão)

**Endpoints (6):**
1. `POST /v2/oauth/token` — Basic Auth (client_id:client_secret), `grant_type=client_credentials` → `access_token`, `expires_in`
2. `GET /v2/balance` — Bearer, scope `balance.read` → `available`, `pending`, `currency`
3. `GET /v2/profile` — Bearer, scope `profile.read` → `name`, `document` (CPF mascarado), `email`, `status`, `kyc_status`
4. `POST /v2/transactions/cashin` — Bearer, scope `pix.receive`, body `{amount, currency?, external_id?, description?}` → PIX QR code
5. `POST /v2/transactions/cashout` — Bearer, scope `pix.send`, body `{external_id, amount, key, key_type?, name, description?}` + headers `X-Signature`/`X-Timestamp`/`X-Nonce` (HMAC-SHA256), retorna 202 + status `accepted`/pending
6. `POST /v2/account/transactions/list` — Bearer, scope `transactions.read`, body `{page?, page_size?, status?, type?, from_date?, to_date?, transaction_id?, external_id?}`, paginação max 100/página

**Erros reais (código → status):**
`UNAUTHORIZED`(401), `FORBIDDEN`(403), `MISSING_REQUIRED_FIELD`(400/422), `INVALID_AMOUNT`(422), `INVALID_CURRENCY`(422), `MISSING_SIGNATURE`(401), `INVALID_TIMESTAMP`(401), `REPLAY_DETECTED`(401), `INVALID_SIGNATURE`(401), `CONFIGURATION_ERROR`(500), `DUPLICATE_EXTERNAL_ID`(409), `NOT_FOUND`(404), `INSUFFICIENT_FUNDS`(422), `DAILY_LIMIT_EXCEEDED`(409), `INVALID_PIX_KEY`(422), `NOT_VERIFIED`(403), `PAYMENT_PROVIDER_ERROR`(502), `PAYMENT_REJECTED`(422), `RATE_LIMITED`(429), `CONFLICT`, `SECURITY_KEY_INVALID`, `SECURITY_KEY_LOCKED`.

**Segurança (cashout, único endpoint assinado):**
- Headers obrigatórios: `X-Signature`, `X-Timestamp`, `X-Nonce`
- Timestamp tolerância ±5min (`TIMESTAMP_TOLERANCE_S = 300`)
- Nonce consumido uma vez (`consumeNonce`) — replay vira `REPLAY_DETECTED`
- Assinatura HMAC-SHA256 sobre `timestamp + nonce + rawBody`, chave de assinatura própria do app (decriptada via `APP_ENCRYPTION_KEY`)
- IP whitelist por app (`isIpAllowed`) — vazio = libera todos
- Verificação de `IP whitelist` ocorre ANTES da verificação de assinatura

**Boas práticas (tool dedicado):**
- Idempotência: usar `external_id` em cashin/cashout, response repetido com mesmo `external_id` retorna `DUPLICATE_EXTERNAL_ID`(409) em vez de duplicar
- Nunca logar `client_secret`, `signing_key`, tokens
- Webhook: validar assinatura sempre antes de processar payload
- Cashout é assíncrono — resposta 202 não é confirmação final, status real vem por webhook ou polling em `transactions/list`
- Valores monetários: API trabalha em reais (decimal), banco interno em centavos — não confundir ao montar `amount`

## Tools MCP

| Tool | Input | Output |
|---|---|---|
| `list_endpoints` | — | lista dos 6 endpoints com método, path, scope, resumo |
| `get_endpoint` | `name: string` | shape completo de request/response, exemplo curl, scope, erros possíveis |
| `get_error_codes` | — | tabela código→status→descrição→quando ocorre |
| `get_security_guide` | — | HMAC, nonce, timestamp, IP whitelist — como assinar cashout corretamente |
| `get_best_practices` | — | idempotência, logging, webhook validation, assincronia, decimal vs centavos |

## Arquivos

- Criar: `src/lib/api-docs/endpoints.ts` — dados estruturados dos 6 endpoints
- Criar: `src/lib/api-docs/errors.ts` — tabela de erros
- Criar: `src/lib/api-docs/security.ts` — guia de segurança
- Criar: `src/lib/api-docs/best-practices.ts` — checklist
- Criar: `src/routes/mcp.ts` — servidor MCP (handlers GET/POST via `@modelcontextprotocol/sdk`), registra as 5 tools
- Modificar: `vercel.json` — rewrite de host `mcp.laranja.site` → `/mcp`
- Modificar: `package.json` — dependência `@modelcontextprotocol/sdk@^1.29.0`

## Testes

- Unit: cada módulo de conteúdo (`endpoints.ts`, `errors.ts`, etc) testa que os dados batem com os valores reais (ex: scopes corretos, status codes corretos) — guarda contra dessincronização futura do código.
- Integração: request HTTP real contra `/mcp` (handshake MCP, `tools/list`, `tools/call` para cada uma das 5 tools) verificando schema de resposta.

## Fora de escopo

- Não reescreve/extrai conteúdo de `docs.tsx`.
- Não adiciona autenticação ao MCP.
- Não cobre endpoints futuros (webhooks de configuração, etc) — só os 6 que existem hoje.
