# MCP Server para Documentação da API LaranjaPay — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Servidor MCP remoto em `/mcp` (aliased a `mcp.laranja.site`) que expõe 5 tools de documentação da API pública LaranjaPay, sem autenticação, com conteúdo verificado contra o código real (não a spec antiga).

**Architecture:** Rota TanStack Start (`src/routes/mcp.ts`) usando `@modelcontextprotocol/sdk` (`McpServer` + `WebStandardStreamableHTTPServerTransport`, modo stateless, `enableJsonResponse: true`). Conteúdo estruturado em TS puro sob `src/lib/api-docs/`. `vercel.json` ganha rewrite de host pro domínio novo.

**Tech Stack:** `@modelcontextprotocol/sdk@^1.29.0`, `zod` (já no projeto), TanStack Start `server.handlers` (Request/Response Web Standard), Vitest.

## Global Constraints

- Sem autenticação no MCP — leitura pública (spec: "Público, sem auth").
- Conteúdo é dado novo estruturado em `src/lib/api-docs/`, NÃO extrai/refatora `src/routes/docs.tsx` (spec: "Dado novo e estruturado só pro MCP").
- Scopes reais (verificados no código, não na spec antiga de 2026-06-17): `pix.receive`, `pix.send`, `balance.read`, `profile.read`, `transactions.read`. `oauth/token` não exige scope (usa Basic Auth client_id:client_secret).
- Erros reais e status HTTP exatos (verificados em `src/lib/api-auth.ts`, `src/routes/api/v2/**`):
  `UNAUTHORIZED`(401), `FORBIDDEN`(403), `MISSING_REQUIRED_FIELD`(400), `INVALID_AMOUNT`(422), `INVALID_CURRENCY`(422), `MISSING_SIGNATURE`(401), `INVALID_TIMESTAMP`(401), `REPLAY_DETECTED`(401), `INVALID_SIGNATURE`(401), `CONFIGURATION_ERROR`(500), `DUPLICATE_EXTERNAL_ID`(409), `NOT_FOUND`(404), `INSUFFICIENT_FUNDS`(422), `DAILY_LIMIT_EXCEEDED`(409), `INVALID_PIX_KEY`(422), `NOT_VERIFIED`(403), `PAYMENT_PROVIDER_ERROR`(502), `PAYMENT_REJECTED`(422), `RATE_LIMITED`(429).
- Timestamp tolerância cashout: `TIMESTAMP_TOLERANCE_S = 5 * 60` (verificado em `src/routes/api/v2/transactions/cashout.ts:7`).
- MCP SDK confirmado nesta sessão (`npm pack @modelcontextprotocol/sdk@1.29.0` + inspeção do `.d.ts`/`.js`):
  - `WebStandardStreamableHTTPServerTransport.handleRequest(req: Request): Promise<Response>` — Web Standard, compatível com `server.handlers` do TanStack Start.
  - Modo stateless: omitir `sessionIdGenerator` nas options.
  - POST exige headers `Accept: application/json, text/event-stream` e `Content-Type: application/json`, senão 406/415.
  - Com `enableJsonResponse: true`, resposta de request único é `Response` com `Content-Type: application/json` e body = objeto JSON-RPC puro (não array, não SSE).
  - Requests não-`initialize` exigem header `mcp-protocol-version` (valores suportados: `2025-11-25`, `2025-06-18`, `2025-03-26` — constante `SUPPORTED_PROTOCOL_VERSIONS` em `node_modules/@modelcontextprotocol/sdk/dist/esm/types.js`).
  - `McpServer.registerTool(name, { title, description, inputSchema? }, async (args) => ({ content: [{ type: 'text', text: '...' }] }))`.

---

### Task 1: Dependência `@modelcontextprotocol/sdk`

**Files:**
- Modify: `package.json`

**Interfaces:**
- Produces: pacote `@modelcontextprotocol/sdk` instalado e importável via `@modelcontextprotocol/sdk/server/mcp.js` e `@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js`.

- [ ] **Step 1: Instalar dependência**

Run: `pnpm add @modelcontextprotocol/sdk@^1.29.0`

- [ ] **Step 2: Verificar instalação**

Run: `node -e "require('@modelcontextprotocol/sdk/package.json')" 2>&1 || node --input-type=module -e "import('@modelcontextprotocol/sdk/server/mcp.js').then(() => console.log('ok'))"`
Expected: `ok` impresso, sem erro de módulo não encontrado.

- [ ] **Step 3: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore: adiciona @modelcontextprotocol/sdk pro MCP server"
```

---

### Task 2: `src/lib/api-docs/endpoints.ts` — dados dos 6 endpoints

**Files:**
- Create: `src/lib/api-docs/endpoints.ts`
- Test: `src/lib/api-docs/endpoints.test.ts`

**Interfaces:**
- Produces:
  - `export interface ApiEndpoint { name: string; method: 'GET' | 'POST'; path: string; scope: string | null; summary: string; auth: string; requestBody?: Record<string, string>; requestExample: string; responseExample: string; errors: string[]; }`
  - `export function listEndpoints(): Array<Pick<ApiEndpoint, 'name' | 'method' | 'path' | 'scope' | 'summary'>>`
  - `export function getEndpoint(name: string): ApiEndpoint | undefined`

- [ ] **Step 1: Write the failing test**

```typescript
// src/lib/api-docs/endpoints.test.ts
import { describe, it, expect } from 'vitest';
import { listEndpoints, getEndpoint } from './endpoints';

describe('endpoints', () => {
  it('lista os 6 endpoints com método, path e scope', () => {
    const list = listEndpoints();
    expect(list).toHaveLength(6);
    const cashin = list.find((e) => e.name === 'cashin');
    expect(cashin).toEqual({
      name: 'cashin',
      method: 'POST',
      path: '/v2/transactions/cashin',
      scope: 'pix.receive',
      summary: cashin?.summary,
    });
  });

  it('get_endpoint retorna detalhes completos do cashout, incluindo headers de assinatura', () => {
    const cashout = getEndpoint('cashout');
    expect(cashout).toBeDefined();
    expect(cashout!.scope).toBe('pix.send');
    expect(cashout!.auth).toContain('X-Signature');
    expect(cashout!.errors).toContain('INSUFFICIENT_FUNDS');
  });

  it('get_endpoint retorna undefined pra nome inexistente', () => {
    expect(getEndpoint('nao_existe')).toBeUndefined();
  });

  it('oauth_token não exige scope (usa Basic Auth)', () => {
    const token = getEndpoint('oauth_token');
    expect(token!.scope).toBeNull();
    expect(token!.auth).toContain('Basic');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node_modules/.bin/vitest run src/lib/api-docs/endpoints.test.ts`
Expected: FAIL — `Cannot find module './endpoints'`

- [ ] **Step 3: Write implementation**

```typescript
// src/lib/api-docs/endpoints.ts
export interface ApiEndpoint {
  name: string;
  method: 'GET' | 'POST';
  path: string;
  scope: string | null;
  summary: string;
  auth: string;
  requestBody?: Record<string, string>;
  requestExample: string;
  responseExample: string;
  errors: string[];
}

export const ENDPOINTS: ApiEndpoint[] = [
  {
    name: 'oauth_token',
    method: 'POST',
    path: '/v2/oauth/token',
    scope: null,
    summary: 'Gera access token via OAuth2 client_credentials.',
    auth: 'Basic Auth: base64(client_id:client_secret) no header Authorization.',
    requestBody: { grant_type: "deve ser 'client_credentials'" },
    requestExample: `curl -X POST https://api.laranja.site/v2/oauth/token \\
  -H "Authorization: Basic $(echo -n 'CLIENT_ID:CLIENT_SECRET' | base64)" \\
  -d "grant_type=client_credentials"`,
    responseExample: JSON.stringify({ access_token: 'eyJ...', expires_in: 3600, meta: { request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' } }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'RATE_LIMITED', 'MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'balance',
    method: 'GET',
    path: '/v2/balance',
    scope: 'balance.read',
    summary: 'Consulta saldo disponível e a liberar da conta.',
    auth: 'Bearer access_token (obtido via oauth_token).',
    requestExample: `curl https://api.laranja.site/v2/balance \\
  -H "Authorization: Bearer ACCESS_TOKEN"`,
    responseExample: JSON.stringify({ success: true, available: 1500.5, pending: 200, currency: 'BRL', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN'],
  },
  {
    name: 'profile',
    method: 'GET',
    path: '/v2/profile',
    scope: 'profile.read',
    summary: 'Consulta dados de perfil do titular da conta (CPF mascarado).',
    auth: 'Bearer access_token.',
    requestExample: `curl https://api.laranja.site/v2/profile \\
  -H "Authorization: Bearer ACCESS_TOKEN"`,
    responseExample: JSON.stringify({ success: true, name: 'Fulano da Silva', document: '***.456.789-**', email: 'fulano@example.com', status: 'active', kyc_status: 'approved', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND'],
  },
  {
    name: 'cashin',
    method: 'POST',
    path: '/v2/transactions/cashin',
    scope: 'pix.receive',
    summary: 'Cria cobrança PIX (gera QR code) para receber pagamento.',
    auth: 'Bearer access_token.',
    requestBody: {
      amount: 'number, obrigatório, em reais (ex: 10.50)',
      currency: "string, opcional, só 'BRL' é aceito",
      external_id: 'string, opcional, idempotência — repetir gera DUPLICATE_EXTERNAL_ID',
      description: 'string, opcional',
    },
    requestExample: `curl -X POST https://api.laranja.site/v2/transactions/cashin \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 10.50, "external_id": "pedido-123"}'`,
    responseExample: JSON.stringify({ success: true, transaction_id: 'uuid', external_id: 'pedido-123', currency: 'BRL', amount: 10.5, fee: 0.2, payment_method: 'pix', payment_info: { qrcode: '00020126...', expiration: 3600, expires_at: '2026-06-20T01:00:00Z' }, status: 'pending_payment', created_at: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'INVALID_CURRENCY', 'DUPLICATE_EXTERNAL_ID', 'NOT_FOUND'],
  },
  {
    name: 'cashout',
    method: 'POST',
    path: '/v2/transactions/cashout',
    scope: 'pix.send',
    summary: 'Envia PIX para uma chave (saída). Assíncrono — retorna 202.',
    auth: 'Bearer access_token + assinatura HMAC obrigatória (headers X-Signature, X-Timestamp, X-Nonce). Veja get_security_guide.',
    requestBody: {
      external_id: 'string, obrigatório, idempotência',
      amount: 'number, obrigatório, em reais',
      key: 'string, obrigatório, chave PIX do destinatário',
      key_type: "string, opcional, default 'random'",
      name: 'string, obrigatório, nome do destinatário',
      description: 'string, opcional',
    },
    requestExample: `curl -X POST https://api.laranja.site/v2/transactions/cashout \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "X-Signature: <hmac_sha256_hex>" \\
  -H "X-Timestamp: <unix_seconds>" \\
  -H "X-Nonce: <uuid_unico>" \\
  -d '{"external_id": "saida-456", "amount": 50, "key": "11999999999", "key_type": "phone", "name": "Maria Souza"}'`,
    responseExample: JSON.stringify({ success: true, data: { transaction_id: 'uuid', external_id: 'saida-456', currency: 'BRL', amount: 50, fee: 1.5, status: 'pending', created_at: '2026-06-20T00:00:00Z' }, message: 'PENDING' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_SIGNATURE', 'INVALID_TIMESTAMP', 'REPLAY_DETECTED', 'INVALID_SIGNATURE', 'CONFIGURATION_ERROR', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'INSUFFICIENT_FUNDS', 'DAILY_LIMIT_EXCEEDED', 'INVALID_PIX_KEY', 'NOT_VERIFIED', 'DUPLICATE_EXTERNAL_ID', 'PAYMENT_PROVIDER_ERROR', 'PAYMENT_REJECTED'],
  },
  {
    name: 'transactions_list',
    method: 'POST',
    path: '/v2/account/transactions/list',
    scope: 'transactions.read',
    summary: 'Lista transações da conta com filtros e paginação (máx 100/página).',
    auth: 'Bearer access_token.',
    requestBody: {
      page: 'number, opcional, default 1',
      page_size: 'number, opcional, default 50, máx 100',
      status: 'string, opcional',
      type: "'cashin' | 'cashout', opcional",
      from_date: 'string YYYY-MM-DD, opcional',
      to_date: 'string YYYY-MM-DD, opcional',
      transaction_id: 'string, opcional',
      external_id: 'string, opcional',
    },
    requestExample: `curl -X POST https://api.laranja.site/v2/account/transactions/list \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"page": 1, "page_size": 20, "type": "cashin"}'`,
    responseExample: JSON.stringify({ success: true, data: [{ transaction_id: 'uuid', type: 'cashin', amount: 10.5, status: 'confirmed', created_at: '2026-06-20T00:00:00Z' }], pagination: { page: 1, page_size: 20, total: 1 }, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN'],
  },
];

export function listEndpoints() {
  return ENDPOINTS.map(({ name, method, path, scope, summary }) => ({ name, method, path, scope, summary }));
}

export function getEndpoint(name: string): ApiEndpoint | undefined {
  return ENDPOINTS.find((e) => e.name === name);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node_modules/.bin/vitest run src/lib/api-docs/endpoints.test.ts`
Expected: PASS, 4/4

- [ ] **Step 5: Commit**

```bash
git add src/lib/api-docs/endpoints.ts src/lib/api-docs/endpoints.test.ts
git commit -m "feat: dados estruturados dos 6 endpoints da API pública"
```

---

### Task 3: `src/lib/api-docs/errors.ts` — tabela de erros

**Files:**
- Create: `src/lib/api-docs/errors.ts`
- Test: `src/lib/api-docs/errors.test.ts`

**Interfaces:**
- Consumes: nenhuma (módulo independente).
- Produces:
  - `export interface ErrorCode { code: string; status: number; description: string; occursOn: string; }`
  - `export function getErrorCodes(): ErrorCode[]`

- [ ] **Step 1: Write the failing test**

```typescript
// src/lib/api-docs/errors.test.ts
import { describe, it, expect } from 'vitest';
import { getErrorCodes } from './errors';

describe('errors', () => {
  it('inclui todos os códigos reais com status correto', () => {
    const codes = getErrorCodes();
    const byCode = Object.fromEntries(codes.map((c) => [c.code, c]));
    expect(byCode.UNAUTHORIZED.status).toBe(401);
    expect(byCode.FORBIDDEN.status).toBe(403);
    expect(byCode.INVALID_AMOUNT.status).toBe(422);
    expect(byCode.REPLAY_DETECTED.status).toBe(401);
    expect(byCode.DUPLICATE_EXTERNAL_ID.status).toBe(409);
    expect(byCode.RATE_LIMITED.status).toBe(429);
    expect(byCode.PAYMENT_PROVIDER_ERROR.status).toBe(502);
  });

  it('tem pelo menos 18 códigos documentados', () => {
    expect(getErrorCodes().length).toBeGreaterThanOrEqual(18);
  });

  it('cada código tem description e occursOn não vazios', () => {
    for (const c of getErrorCodes()) {
      expect(c.description.length).toBeGreaterThan(0);
      expect(c.occursOn.length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node_modules/.bin/vitest run src/lib/api-docs/errors.test.ts`
Expected: FAIL — `Cannot find module './errors'`

- [ ] **Step 3: Write implementation**

```typescript
// src/lib/api-docs/errors.ts
export interface ErrorCode {
  code: string;
  status: number;
  description: string;
  occursOn: string;
}

export const ERROR_CODES: ErrorCode[] = [
  { code: 'UNAUTHORIZED', status: 401, description: 'Token Bearer ausente, inválido ou expirado; ou Basic Auth ausente/inválido em oauth_token.', occursOn: 'todos os endpoints autenticados' },
  { code: 'FORBIDDEN', status: 403, description: 'App não tem o scope necessário pra esse endpoint, ou IP do cliente não está na whitelist do app.', occursOn: 'todos os endpoints com scope' },
  { code: 'MISSING_REQUIRED_FIELD', status: 400, description: 'Body da requisição inválido (JSON malformado) ou campo obrigatório ausente.', occursOn: 'oauth_token, cashin, cashout' },
  { code: 'INVALID_AMOUNT', status: 422, description: 'Campo amount ausente, não numérico ou <= 0.', occursOn: 'cashin, cashout' },
  { code: 'INVALID_CURRENCY', status: 422, description: 'Moeda diferente de BRL informada.', occursOn: 'cashin' },
  { code: 'MISSING_SIGNATURE', status: 401, description: 'Faltou um dos headers X-Signature, X-Timestamp ou X-Nonce.', occursOn: 'cashout' },
  { code: 'INVALID_TIMESTAMP', status: 401, description: 'X-Timestamp fora da tolerância de ±5 minutos do horário do servidor.', occursOn: 'cashout' },
  { code: 'REPLAY_DETECTED', status: 401, description: 'X-Nonce já foi usado antes — requisição rejeitada como possível replay attack.', occursOn: 'cashout' },
  { code: 'INVALID_SIGNATURE', status: 401, description: 'Assinatura HMAC-SHA256 não corresponde ao corpo+timestamp+nonce esperado.', occursOn: 'cashout' },
  { code: 'CONFIGURATION_ERROR', status: 500, description: 'Erro interno de configuração (chave de criptografia ausente ou inválida). Não é erro do cliente.', occursOn: 'cashout' },
  { code: 'DUPLICATE_EXTERNAL_ID', status: 409, description: 'external_id já foi usado numa transação anterior — use pra checar idempotência, não retry.', occursOn: 'cashin, cashout' },
  { code: 'NOT_FOUND', status: 404, description: 'Recurso não encontrado (ex: usuário do app não existe mais).', occursOn: 'profile, cashin' },
  { code: 'INSUFFICIENT_FUNDS', status: 422, description: 'Saldo disponível insuficiente pra cobrir o valor + taxa do cashout.', occursOn: 'cashout' },
  { code: 'DAILY_LIMIT_EXCEEDED', status: 409, description: 'Limite diário de envio PIX da conta foi excedido.', occursOn: 'cashout' },
  { code: 'INVALID_PIX_KEY', status: 422, description: 'Chave PIX (key) informada é inválida ou não corresponde ao key_type.', occursOn: 'cashout' },
  { code: 'NOT_VERIFIED', status: 403, description: 'Conta não passou verificação KYC necessária pra enviar PIX.', occursOn: 'cashout' },
  { code: 'PAYMENT_PROVIDER_ERROR', status: 502, description: 'Provedor de pagamento (BSPay) retornou erro — tentar novamente mais tarde.', occursOn: 'cashout' },
  { code: 'PAYMENT_REJECTED', status: 422, description: 'Provedor de pagamento rejeitou a transação (ex: dados do destinatário inválidos).', occursOn: 'cashout' },
  { code: 'RATE_LIMITED', status: 429, description: 'Muitas tentativas de autenticação em pouco tempo — aguardar antes de tentar de novo.', occursOn: 'oauth_token' },
];

export function getErrorCodes(): ErrorCode[] {
  return ERROR_CODES;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node_modules/.bin/vitest run src/lib/api-docs/errors.test.ts`
Expected: PASS, 3/3

- [ ] **Step 5: Commit**

```bash
git add src/lib/api-docs/errors.ts src/lib/api-docs/errors.test.ts
git commit -m "feat: tabela de códigos de erro reais da API pública"
```

---

### Task 4: `src/lib/api-docs/security.ts` — guia de segurança

**Files:**
- Create: `src/lib/api-docs/security.ts`
- Test: `src/lib/api-docs/security.test.ts`

**Interfaces:**
- Produces: `export function getSecurityGuide(): string`

- [ ] **Step 1: Write the failing test**

```typescript
// src/lib/api-docs/security.test.ts
import { describe, it, expect } from 'vitest';
import { getSecurityGuide } from './security';

describe('security guide', () => {
  it('cobre HMAC, nonce, timestamp e IP whitelist', () => {
    const guide = getSecurityGuide();
    expect(guide).toContain('HMAC-SHA256');
    expect(guide).toContain('X-Nonce');
    expect(guide).toContain('X-Timestamp');
    expect(guide).toContain('±5 min');
    expect(guide).toContain('IP whitelist');
    expect(guide).toContain('X-Signature');
  });

  it('explica a ordem de validação (IP antes da assinatura)', () => {
    const guide = getSecurityGuide();
    const ipIdx = guide.indexOf('IP whitelist');
    const sigIdx = guide.indexOf('Assinatura HMAC');
    expect(ipIdx).toBeGreaterThan(-1);
    expect(sigIdx).toBeGreaterThan(-1);
    expect(ipIdx).toBeLessThan(sigIdx);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node_modules/.bin/vitest run src/lib/api-docs/security.test.ts`
Expected: FAIL — `Cannot find module './security'`

- [ ] **Step 3: Write implementation**

```typescript
// src/lib/api-docs/security.ts
export function getSecurityGuide(): string {
  return `# Guia de Segurança — Cashout (/v2/transactions/cashout)

O único endpoint que exige assinatura é o cashout (envio de PIX). Os outros endpoints usam só Bearer token.

## 1. IP whitelist
Se o app tiver IPs cadastrados na whitelist, a requisição só é aceita vindo de um desses IPs.
Sem whitelist cadastrada = qualquer IP é aceito. Verificado ANTES da assinatura.

## 2. Headers obrigatórios
- X-Signature: assinatura HMAC-SHA256 em hex
- X-Timestamp: unix timestamp (segundos) do momento do envio
- X-Nonce: UUID único por requisição (nunca reaproveitar)

## 3. Tolerância de timestamp
X-Timestamp deve estar dentro de ±5 min (300s) do horário do servidor. Fora disso: INVALID_TIMESTAMP.

## 4. Anti-replay (nonce)
Cada X-Nonce só pode ser usado uma vez. Reaproveitar um nonce já visto: REPLAY_DETECTED.
Gere um UUID v4 novo pra cada requisição.

## 5. Assinatura HMAC
Calcule HMAC-SHA256 usando sua signing_key (fornecida na criação do app) sobre a concatenação:
  timestamp + nonce + raw_body
Onde raw_body é o JSON exato enviado no corpo (string, antes de qualquer parse).
Envie o resultado em hex no header X-Signature.

Exemplo (Node.js):
\`\`\`js
const crypto = require('crypto');
const payload = timestamp + nonce + rawBodyString;
const signature = crypto.createHmac('sha256', signingKey).update(payload).digest('hex');
\`\`\`

## Ordem de validação no servidor
1. Bearer token válido (UNAUTHORIZED)
2. Scope pix.send presente (FORBIDDEN)
3. IP whitelist (FORBIDDEN)
4. Headers de assinatura presentes (MISSING_SIGNATURE)
5. Timestamp dentro da tolerância (INVALID_TIMESTAMP)
6. Nonce não usado antes (REPLAY_DETECTED)
7. Assinatura HMAC válida (INVALID_SIGNATURE)
`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node_modules/.bin/vitest run src/lib/api-docs/security.test.ts`
Expected: PASS, 2/2

- [ ] **Step 5: Commit**

```bash
git add src/lib/api-docs/security.ts src/lib/api-docs/security.test.ts
git commit -m "feat: guia de segurança (HMAC, nonce, IP whitelist) pra cashout"
```

---

### Task 5: `src/lib/api-docs/best-practices.ts` — checklist de boas práticas

**Files:**
- Create: `src/lib/api-docs/best-practices.ts`
- Test: `src/lib/api-docs/best-practices.test.ts`

**Interfaces:**
- Produces: `export function getBestPractices(): string`

- [ ] **Step 1: Write the failing test**

```typescript
// src/lib/api-docs/best-practices.test.ts
import { describe, it, expect } from 'vitest';
import { getBestPractices } from './best-practices';

describe('best practices', () => {
  it('cobre idempotência, logging, webhook e assincronia', () => {
    const bp = getBestPractices();
    expect(bp).toContain('external_id');
    expect(bp).toContain('DUPLICATE_EXTERNAL_ID');
    expect(bp).toContain('nunca logar');
    expect(bp.toLowerCase()).toContain('webhook');
    expect(bp).toContain('202');
    expect(bp).toContain('centavos');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node_modules/.bin/vitest run src/lib/api-docs/best-practices.test.ts`
Expected: FAIL — `Cannot find module './best-practices'`

- [ ] **Step 3: Write implementation**

```typescript
// src/lib/api-docs/best-practices.ts
export function getBestPractices(): string {
  return `# Boas Práticas — API LaranjaPay

## Idempotência
Sempre envie external_id em cashin e cashout. Se você reenviar a mesma requisição
(ex: timeout de rede e retry), o mesmo external_id retorna DUPLICATE_EXTERNAL_ID (409)
em vez de criar uma transação duplicada. Trate esse erro como "já processado", não como falha.

## Nunca logar segredos
Nunca logar client_secret, signing_key ou access_token em texto plano — nem em logs de erro,
nem em ferramentas de observabilidade. Mascare ou omita esses campos.

## Webhooks
Sempre valide a assinatura do webhook antes de processar o payload. Não confie no payload
só porque chegou no endpoint configurado — qualquer um pode enviar POST pra essa URL.

## Cashout é assíncrono
POST /v2/transactions/cashout retorna 202 (Accepted) imediatamente, com status inicial
'pending'. Isso NÃO é confirmação de que o PIX foi enviado. O status final chega por
webhook ou consultando POST /v2/account/transactions/list com o transaction_id.
Não trate o 202 como sucesso definitivo.

## Valores monetários: decimal vs centavos
A API pública trabalha sempre em reais decimais (ex: amount: 10.50 = R$10,50).
Internamente o sistema guarda em centavos — isso é detalhe de implementação, não afeta
o que você envia/recebe pela API. Não multiplique nem divida por 100 ao chamar a API.

## Rate limiting
oauth_token tem rate limiting por client_id. Se receber RATE_LIMITED (429), espere antes
de tentar de novo — não faça retry imediato em loop.
`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node_modules/.bin/vitest run src/lib/api-docs/best-practices.test.ts`
Expected: PASS, 1/1

- [ ] **Step 5: Commit**

```bash
git add src/lib/api-docs/best-practices.ts src/lib/api-docs/best-practices.test.ts
git commit -m "feat: checklist de boas práticas da API pública"
```

---

### Task 6: `src/routes/mcp.ts` — servidor MCP

**Files:**
- Create: `src/routes/mcp.ts`
- Test: `src/routes/mcp.test.ts`

**Interfaces:**
- Consumes:
  - `listEndpoints()`, `getEndpoint(name)` de `@/lib/api-docs/endpoints` (Task 2)
  - `getErrorCodes()` de `@/lib/api-docs/errors` (Task 3)
  - `getSecurityGuide()` de `@/lib/api-docs/security` (Task 4)
  - `getBestPractices()` de `@/lib/api-docs/best-practices` (Task 5)
- Produces: `export const Route` (TanStack file route `/mcp`) com handlers `GET`, `POST`, `DELETE` que delegam pro transporte MCP.

- [ ] **Step 1: Write the failing test**

```typescript
// src/routes/mcp.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { Route } from './mcp';

const handlers = Route.options.server!.handlers as unknown as {
  POST: (ctx: { request: Request }) => Promise<Response>;
};
const POST = handlers.POST;

const PROTOCOL_VERSION = '2025-06-18';

function mcpRequest(body: unknown, extraHeaders: Record<string, string> = {}) {
  return new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

async function initialize() {
  const res = await POST({
    request: mcpRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' },
      },
    }),
  });
  expect(res.status).toBe(200);
  return res.json();
}

describe('MCP server (/mcp)', () => {
  it('responde initialize com serverInfo', async () => {
    const body = await initialize();
    expect(body.result.serverInfo.name).toBe('laranjapay-api-docs');
  });

  it('lista as 5 tools em tools/list', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const names = body.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual([
      'get_best_practices',
      'get_endpoint',
      'get_error_codes',
      'get_security_guide',
      'list_endpoints',
    ]);
  });

  it('tools/call list_endpoints retorna os 6 endpoints', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_endpoints', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const parsed = JSON.parse(body.result.content[0].text);
    expect(parsed).toHaveLength(6);
  });

  it('tools/call get_endpoint com nome inválido retorna isError', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_endpoint', arguments: { name: 'inexistente' } } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    expect(body.result.isError).toBe(true);
  });

  it('tools/call get_security_guide retorna texto com HMAC', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_security_guide', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    expect(body.result.content[0].text).toContain('HMAC-SHA256');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node_modules/.bin/vitest run src/routes/mcp.test.ts`
Expected: FAIL — `Cannot find module './mcp'`

- [ ] **Step 3: Write implementation**

```typescript
// src/routes/mcp.ts
import { createFileRoute } from '@tanstack/react-router';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { listEndpoints, getEndpoint } from '@/lib/api-docs/endpoints';
import { getErrorCodes } from '@/lib/api-docs/errors';
import { getSecurityGuide } from '@/lib/api-docs/security';
import { getBestPractices } from '@/lib/api-docs/best-practices';

function buildServer(): McpServer {
  const server = new McpServer({ name: 'laranjapay-api-docs', version: '1.0.0' });

  server.registerTool(
    'list_endpoints',
    {
      title: 'List API Endpoints',
      description: 'Lista todos os endpoints da API pública LaranjaPay (método, path, scope, resumo).',
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(listEndpoints(), null, 2) }],
    }),
  );

  server.registerTool(
    'get_endpoint',
    {
      title: 'Get Endpoint Details',
      description: 'Detalhes completos de um endpoint: request/response, exemplo curl, scope, erros possíveis. Nomes válidos: oauth_token, balance, profile, cashin, cashout, transactions_list.',
      inputSchema: { name: z.string() },
    },
    async ({ name }) => {
      const endpoint = getEndpoint(name);
      if (!endpoint) {
        return {
          content: [{ type: 'text', text: `Endpoint "${name}" não encontrado. Use list_endpoints pra ver os nomes válidos.` }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: JSON.stringify(endpoint, null, 2) }] };
    },
  );

  server.registerTool(
    'get_error_codes',
    {
      title: 'Get Error Codes',
      description: 'Tabela de todos os códigos de erro da API: código, status HTTP, descrição, em qual endpoint ocorre.',
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(getErrorCodes(), null, 2) }],
    }),
  );

  server.registerTool(
    'get_security_guide',
    {
      title: 'Get Security Guide',
      description: 'Guia de segurança: HMAC-SHA256, nonce anti-replay, IP whitelist, tolerância de timestamp — como assinar requisições de cashout.',
    },
    async () => ({
      content: [{ type: 'text', text: getSecurityGuide() }],
    }),
  );

  server.registerTool(
    'get_best_practices',
    {
      title: 'Get Best Practices',
      description: 'Boas práticas: idempotência via external_id, nunca logar secrets, validação de webhook, assincronia do cashout, decimal vs centavos.',
    },
    async () => ({
      content: [{ type: 'text', text: getBestPractices() }],
    }),
  );

  return server;
}

async function handleMcpRequest(request: Request): Promise<Response> {
  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export const Route = createFileRoute('/mcp')({
  server: {
    handlers: {
      GET: async ({ request }) => handleMcpRequest(request),
      POST: async ({ request }) => handleMcpRequest(request),
      DELETE: async ({ request }) => handleMcpRequest(request),
    },
  },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node_modules/.bin/vitest run src/routes/mcp.test.ts`
Expected: PASS, 5/5

- [ ] **Step 5: Commit**

```bash
git add src/routes/mcp.ts src/routes/mcp.test.ts
git commit -m "feat: servidor MCP em /mcp com 5 tools de documentação da API"
```

---

### Task 7: Rewrite de host `mcp.laranja.site` → `/mcp`

**Files:**
- Modify: `vercel.json`

**Interfaces:**
- Consumes: rota `/mcp` criada na Task 6.
- Produces: requisições a `mcp.laranja.site/*` são reescritas pra `/mcp` no mesmo deploy.

- [ ] **Step 1: Editar `vercel.json`**

Estado atual (verificado nesta sessão):
```json
{
  "crons": [
    {
      "path": "/api/cron/deliver-webhooks",
      "schedule": "0 0 * * *"
    }
  ],
  "redirects": [
    {
      "source": "/",
      "has": [{ "type": "host", "value": "api.laranja.site" }],
      "destination": "https://api.laranja.site/docs",
      "permanent": false
    }
  ],
  "rewrites": [
    { "source": "/v2/:path*", "destination": "/api/v2/:path*" }
  ]
}
```

Novo conteúdo (acrescenta rewrite condicionado ao host `mcp.laranja.site`):
```json
{
  "crons": [
    {
      "path": "/api/cron/deliver-webhooks",
      "schedule": "0 0 * * *"
    }
  ],
  "redirects": [
    {
      "source": "/",
      "has": [{ "type": "host", "value": "api.laranja.site" }],
      "destination": "https://api.laranja.site/docs",
      "permanent": false
    }
  ],
  "rewrites": [
    { "source": "/v2/:path*", "destination": "/api/v2/:path*" },
    {
      "source": "/:path*",
      "has": [{ "type": "host", "value": "mcp.laranja.site" }],
      "destination": "/mcp"
    }
  ]
}
```

- [ ] **Step 2: Validar JSON**

Run: `node -e "JSON.parse(require('fs').readFileSync('vercel.json', 'utf-8')); console.log('valid')"`
Expected: `valid`

- [ ] **Step 3: Commit**

```bash
git add vercel.json
git commit -m "chore: rewrite de host mcp.laranja.site para rota /mcp"
```

**Nota pro deploy:** depois do merge, o domínio `mcp.laranja.site` precisa ser adicionado ao projeto Vercel (Dashboard → Domains) e o DNS apontado — esse passo é manual, fora do escopo de código deste plano.

---

## Self-Review (executado ao escrever este plano)

**Spec coverage:** todos os itens da spec (`docs/superpowers/specs/2026-06-20-mcp-api-docs-design.md`) têm task correspondente — arquitetura/hosting (Task 6+7), 6 endpoints (Task 2), erros (Task 3), segurança (Task 4), boas práticas (Task 5), dependência SDK (Task 1). Nenhum gap encontrado.

**Placeholder scan:** nenhum TBD/TODO; todo código de teste e implementação está completo, sem trechos "similar to Task N".

**Type consistency:** `ApiEndpoint`, `ErrorCode` e as 4 funções de leitura (`listEndpoints`, `getEndpoint`, `getErrorCodes`, `getSecurityGuide`, `getBestPractices`) são definidos uma vez (Tasks 2-5) e consumidos com a mesma assinatura na Task 6 — confirmado por leitura cruzada antes de salvar o plano.
