# OnlyUp Payment Provider Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar OnlyUp como provedor PIX primário, mantendo GGPix funcional como secundário, preparando a base para multi-carteira futura.

**Architecture:** Cria adapter `onlyup/` paralelo ao `ggpix/` existente, implementando a mesma interface `PixProvider`. O singleton `pix` em `instance.ts` passa a apontar para OnlyUp; `ggpix` é mantido exportado; `treasury` (crypto) continua em GGPix pois OnlyUp não oferece esse recurso. Uma migration muda o DEFAULT das colunas `provider` no banco de `'ggpix'` para `'onlyup'`, sem alterar todos os call sites.

**Tech Stack:** Node.js `node:https` (mesma estratégia do GGPix para evitar problemas de undici/http2), OAuth2 client_credentials com MTLS, duas base URLs da OnlyUp (api.pix e accounts).

## Global Constraints

- Não remover nenhum arquivo/export do GGPix — ele deve continuar funcional
- Todos os valores monetários são **centavos inteiros** internamente; OnlyUp usa decimal BRL (ex: `"10.50"`) no payload — converter na borda
- `pix` (singleton principal exportado de `instance.ts`) deve continuar sendo do tipo `PixProvider` — nenhum chamador existente pode quebrar
- TDD: escrever teste falhando antes de implementar
- Commits frequentes por task

---

## File Structure

```
src/lib/payments/
  onlyup/
    auth.ts          ← OAuth2 token cache (novo)
    real.ts          ← PixProvider implementation (novo)
    mock.ts          ← mock determinístico (novo)
    webhook.ts       ← parser de eventos + validação de header (novo)
    webhook-handler.ts ← business logic (novo, reutiliza processCobrancaWebhook)
  instance.ts        ← MODIFICAR: pix=OnlyUp, ggpix=GGPix, treasury=GGPix
  types.ts           ← sem alteração

src/lib/api/
  treasury.functions.ts  ← MODIFICAR: importar ggpix em vez de pix para crypto

src/routes/api/webhook/
  onlyup.$token.ts   ← nova rota webhook (novo)

src/db/migrations/
  XXXX_onlyup_provider_default.sql  ← migration de default (novo)
```

---

### Task 1: OnlyUp OAuth2 Auth Client

**Files:**
- Create: `src/lib/payments/onlyup/auth.ts`
- Test: `src/lib/payments/onlyup/auth.test.ts`

**Interfaces:**
- Produces: `getOnlyUpToken(cfg: OnlyUpAuthConfig): Promise<string>` — retorna Bearer token válido, refresca automaticamente antes do vencimento

**Context:**

OnlyUp usa OAuth2 `client_credentials` com MTLS obrigatório:
- Token endpoint: `https://api.pix.onlyup.com/oauth/token`
- Content-Type: `application/x-www-form-urlencoded`
- Rate limit: 10 req/min
- TTL: 300 segundos (token expira em 5 min)
- Usar MTLS: passar `cert` + `key` (PEM strings das env vars) no agente TLS

```
POST https://api.pix.onlyup.com/oauth/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&client_id=XXX&client_secret=YYY

→ { access_token: "eyJ...", expires_in: 300, token_type: "Bearer" }
```

- [ ] **Step 1: Escrever teste falhando**

```typescript
// src/lib/payments/onlyup/auth.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFetch = vi.fn();

describe('getOnlyUpToken', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('busca token e retorna access_token', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ access_token: 'tok-abc', expires_in: 300, token_type: 'Bearer' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'id1', clientSecret: 'sec1',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const token = await auth.getToken();
    expect(token).toBe('tok-abc');
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it('reutiliza token cacheado antes do vencimento', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: 'tok-xyz', expires_in: 300, token_type: 'Bearer' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'id1', clientSecret: 'sec1',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    await auth.getToken();
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledOnce(); // cache hit na segunda chamada
  });

  it('lança em resposta não-2xx', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false, status: 401,
      json: async () => ({ error: 'invalid_client' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'bad', clientSecret: 'bad',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    await expect(auth.getToken()).rejects.toThrow('onlyup: token falhou (401)');
  });
});
```

- [ ] **Step 2: Rodar teste para confirmar falha**

```bash
cd /Users/r.montoya/projetos/ultrapay
npx vitest run src/lib/payments/onlyup/auth.test.ts
```
Expected: FAIL — "Cannot find module './auth'"

- [ ] **Step 3: Implementar auth.ts**

```typescript
// src/lib/payments/onlyup/auth.ts
import { request as httpsRequest } from 'node:https';

export interface OnlyUpAuthConfig {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  mtlsCert: string;
  mtlsKey: string;
  /** Injetado em testes; em produção usa node:https com MTLS. */
  fetchImpl?: typeof fetch;
}

interface TokenCache {
  token: string;
  expiresAt: number; // ms epoch
}

export interface OnlyUpAuth {
  getToken(): Promise<string>;
}

/**
 * Cria cliente de autenticação OAuth2 para OnlyUp.
 * Token é cacheado em memória e renovado 30s antes do vencimento.
 * MTLS: cert + key PEM passados no agente TLS (obrigatório pela OnlyUp).
 */
export function createOnlyUpAuth(cfg: OnlyUpAuthConfig): OnlyUpAuth {
  let cache: TokenCache | null = null;

  function makeProxyFetch(): typeof fetch {
    return (url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((resolve, reject) => {
        const body = (init?.body as string) ?? '';
        const u = new URL(String(url));
        const req = httpsRequest(
          {
            hostname: u.hostname,
            port: u.port || 443,
            path: u.pathname + u.search,
            method: init?.method ?? 'POST',
            headers: {
              ...(init?.headers as Record<string, string> ?? {}),
              'content-length': Buffer.byteLength(body).toString(),
            },
            ...(cfg.mtlsCert ? { cert: cfg.mtlsCert } : {}),
            ...(cfg.mtlsKey ? { key: cfg.mtlsKey } : {}),
          },
          (res) => {
            let data = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { data += c; });
            res.on('end', () => {
              const status = res.statusCode ?? 0;
              resolve({
                ok: status >= 200 && status < 300,
                status,
                json: async () => JSON.parse(data),
                text: async () => data,
              } as Response);
            });
          },
        );
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
      });
  }

  const doFetch = cfg.fetchImpl ?? makeProxyFetch();

  return {
    async getToken(): Promise<string> {
      if (cache && Date.now() < cache.expiresAt - 30_000) return cache.token;

      const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
      }).toString();

      const res = await doFetch(cfg.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      });

      if (!res.ok) {
        throw new Error(`onlyup: token falhou (${res.status})`);
      }

      const json = (await res.json()) as { access_token: string; expires_in: number };
      cache = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
      return cache.token;
    },
  };
}
```

- [ ] **Step 4: Rodar teste para confirmar aprovação**

```bash
npx vitest run src/lib/payments/onlyup/auth.test.ts
```
Expected: 3 PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/payments/onlyup/auth.ts src/lib/payments/onlyup/auth.test.ts
git commit -m "feat(payments): onlyup auth client com cache de token OAuth2 + MTLS"
```

---

### Task 2: OnlyUp PixProvider Real Adapter

**Files:**
- Create: `src/lib/payments/onlyup/real.ts`
- Test: `src/lib/payments/onlyup/real.test.ts`

**Interfaces:**
- Consumes: `OnlyUpAuth.getToken()` de `auth.ts`
- Consumes: tipos de `../types.ts` — `PixProvider`, `CashInInput`, `CashInResult`, etc.
- Produces: `createRealOnlyUp(cfg: RealOnlyUpConfig): PixProvider`

**Context sobre a API OnlyUp:**

```
PIX BASE:      https://api.pix.onlyup.com.br
ACCOUNTS BASE: https://accounts.onlyup.com.br/api/v2

-- Cash-in (criar QR Code) --
POST https://api.pix.onlyup.com.br/cob
Authorization: Bearer {token}
{
  "chave": "{ONLYUP_PIX_KEY}",              // chave PIX do recebedor (merchant)
  "calendario": { "expiracao": 3600 },       // segundos até expirar
  "devedor": { "nome": "João", "cpf": "12345678900" },
  "valor": { "original": "10.50" },          // DECIMAL BRL (não centavos!)
  "infoAdicionais": [{ "nome": "ref", "valor": "{externalId}" }]
}
→ 201 { "txid": "abc123", "pixCopiaECola": "00020126...", ... }
  Armazenar como providerRef: "in:{txid}"

-- Obter detalhes do QR (cash-in) --
GET https://api.pix.onlyup.com.br/cob/{txid}
→ { "txid": "...", "status": "ATIVA"|"CONCLUIDA"|"REMOVIDA_PELO_USUARIO_RECEBEDOR", "valor": { "original": "10.50" }, ... }

-- Cash-out (transferência por chave PIX) --
POST https://accounts.onlyup.com.br/api/v2/pix/payments/dict
Authorization: Bearer {token}
x-idempotency-key: {externalId}
{
  "pixKey": "cpf|email|phone|evp",
  "creditorDocument": "{recipientDocument}",  // CPF/CNPJ do recebedor
  "payment": { "amount": "10.50" },           // DECIMAL BRL
  "description": "...",
  "priority": "HIGH"                          // bypassa fila (requer creditorDocument)
}
→ 202 Accepted  (assíncrono)
  Armazenar como providerRef: "out:{externalId}"

-- Obter status do cash-out --
GET https://accounts.onlyup.com.br/api/v2/pix/payments/idempotencyKey/{externalId}
→ { status: "PROCESSANDO"|"CONCLUIDA"|"FALHA"|..., endToEndId: "...", ... }

-- Saldo --
GET https://accounts.onlyup.com.br/api/v2/accounts/balances/
→ { "balance": "1000.50" }  // DECIMAL BRL — verificar campo exato na API real

-- Configurar webhook --
PUT https://api.pix.onlyup.com.br/webhook/{ONLYUP_PIX_KEY}
{ "webhookUrl": "https://app.laranja.site/api/webhook/onlyup/{TOKEN}" }
```

> **ATENÇÃO:** Os campos exatos da resposta (ex: `pixCopiaECola` vs `pixCopyPaste`, formato do `balance`) devem ser confirmados com credenciais reais. Os nomes acima são os mais prováveis com base no padrão BACEN + docs parciais. O adapter usa defensive access (`json.field ?? ''`) para tolerar variações.

**Status mapping OnlyUp → TxStatus:**
- `ATIVA` → `pending`
- `CONCLUIDA` → `paid`
- `REMOVIDA_PELO_USUARIO_RECEBEDOR`, `REMOVIDA_PELO_PSP` → `canceled`
- `PROCESSANDO`, `EM_PROCESSAMENTO` → `pending`
- `FALHA`, `DEVOLVIDA` → `failed`
- default → `pending`

- [ ] **Step 1: Escrever testes falhando**

```typescript
// src/lib/payments/onlyup/real.test.ts
import { describe, it, expect, vi } from 'vitest';
import { createRealOnlyUp } from './real';

function makeMockAuth(token = 'test-token') {
  return { getToken: vi.fn().mockResolvedValue(token) };
}

function makeMockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

describe('createRealOnlyUp.cashIn', () => {
  it('cria QR e retorna providerRef in:{txid} + copyPaste', async () => {
    const fetchImpl = makeMockFetch(201, {
      txid: 'txid-abc',
      pixCopiaECola: '00020126...',
    });
    const pix = createRealOnlyUp({
      pixBaseUrl: 'https://api.pix.onlyup.com.br',
      accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
      pixKey: 'merchant@pix.com',
      auth: makeMockAuth(),
      fetchImpl,
    });

    const result = await pix.cashIn({
      amountCents: 1050,
      externalId: 'ext-1',
      description: 'Test',
      payer: { name: 'João', document: '12345678900' },
    });

    expect(result.providerRef).toBe('in:txid-abc');
    expect(result.copyPaste).toBe('00020126...');
    // verifica que valor foi enviado como decimal BRL
    const call = fetchImpl.mock.calls[0];
    const body = JSON.parse(call[1].body as string);
    expect(body.valor.original).toBe('10.50');
  });
});

describe('createRealOnlyUp.cashOut', () => {
  it('cria transferência e retorna providerRef out:{externalId}', async () => {
    const fetchImpl = makeMockFetch(202, {});
    const pix = createRealOnlyUp({
      pixBaseUrl: 'https://api.pix.onlyup.com.br',
      accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
      pixKey: 'merchant@pix.com',
      auth: makeMockAuth(),
      fetchImpl,
    });

    const result = await pix.cashOut({
      amountCents: 5000,
      externalId: 'ext-2',
      pixKey: '98765432100',
      pixKeyType: 'CPF',
      recipientDocument: '98765432100',
    });

    expect(result.providerRef).toBe('out:ext-2');
    expect(result.status).toBe('pending');
    // verifica x-idempotency-key
    const call = fetchImpl.mock.calls[0];
    expect(call[1].headers['x-idempotency-key']).toBe('ext-2');
  });
});

describe('createRealOnlyUp.getBalance', () => {
  it('converte saldo decimal BRL para centavos', async () => {
    const fetchImpl = makeMockFetch(200, { balance: '1000.50' });
    const pix = createRealOnlyUp({
      pixBaseUrl: 'https://api.pix.onlyup.com.br',
      accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
      pixKey: 'merchant@pix.com',
      auth: makeMockAuth(),
      fetchImpl,
    });

    const result = await pix.getBalance();
    expect(result.availableCents).toBe(100050);
  });
});
```

- [ ] **Step 2: Rodar testes para confirmar falha**

```bash
npx vitest run src/lib/payments/onlyup/real.test.ts
```
Expected: FAIL — "Cannot find module './real'"

- [ ] **Step 3: Implementar real.ts**

```typescript
// src/lib/payments/onlyup/real.ts
import { request as httpsRequest } from 'node:https';
import type {
  BalanceResult, CashInInput, CashInResult, CashOutInput, CashOutResult,
  DecodeResult, PixProvider, ProviderTx, TxStatus,
} from '../types';
import type { OnlyUpAuth } from './auth';

export interface RealOnlyUpConfig {
  pixBaseUrl: string;
  accountsBaseUrl: string;
  pixKey: string;     // chave PIX do merchant (usada no /cob e /webhook/{chave})
  auth: OnlyUpAuth;
  /** Injetado em testes. Produção usa node:https. */
  fetchImpl?: typeof fetch;
}

function makeFetch(): typeof fetch {
  return (url: RequestInfo | URL, init?: RequestInit) =>
    new Promise((resolve, reject) => {
      const body = (init?.body as string) ?? '';
      const u = new URL(String(url));
      const headers: Record<string, string> = {
        ...(init?.headers as Record<string, string> ?? {}),
      };
      if (body) headers['content-length'] = Buffer.byteLength(body).toString();
      const req = httpsRequest(
        {
          hostname: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          method: init?.method ?? 'GET',
          headers,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (c) => { data += c; });
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            resolve({
              ok: status >= 200 && status < 300,
              status,
              text: async () => data,
              json: async () => JSON.parse(data),
            } as Response);
          });
        },
      );
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
}

function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'CONCLUIDA': return 'paid';
    case 'REMOVIDA_PELO_USUARIO_RECEBEDOR':
    case 'REMOVIDA_PELO_PSP': return 'canceled';
    case 'FALHA':
    case 'DEVOLVIDA': return 'failed';
    default: return 'pending';
  }
}

/** Converte centavos inteiros → string decimal BRL (padrão PIX BACEN). */
function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Converte string decimal BRL → centavos inteiros. */
function decimalToCents(value: unknown): number {
  const n = Number(String(value ?? '0').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function createRealOnlyUp(cfg: RealOnlyUpConfig): PixProvider {
  const doFetch = cfg.fetchImpl ?? makeFetch();

  async function authHeaders(): Promise<Record<string, string>> {
    const token = await cfg.auth.getToken();
    return { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' };
  }

  async function pixGet(path: string): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.pixBaseUrl}${path}`, {
      method: 'GET',
      headers: await authHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (!res.ok) throw new Error(`onlyup: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Record<string, unknown>;
  }

  async function pixPost(path: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await doFetch(`${cfg.pixBaseUrl}${path}`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = {}; }
    return { status: res.status, json };
  }

  async function accountsPost(path: string, body: unknown, extraHeaders: Record<string, string> = {}): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await doFetch(`${cfg.accountsBaseUrl}${path}`, {
      method: 'POST',
      headers: { ...(await authHeaders()), ...extraHeaders },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = {}; }
    return { status: res.status, json };
  }

  async function accountsGet(path: string): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.accountsBaseUrl}${path}`, {
      method: 'GET',
      headers: await authHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (!res.ok) throw new Error(`onlyup: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Record<string, unknown>;
  }

  return {
    async cashIn(input: CashInInput): Promise<CashInResult> {
      const devedor: Record<string, string> = { nome: input.payer.name };
      const doc = input.payer.document.replace(/\D/g, '');
      if (doc.length === 11) devedor.cpf = doc;
      else if (doc.length === 14) devedor.cnpj = doc;

      const { status, json } = await pixPost('/cob', {
        chave: cfg.pixKey,
        calendario: { expiracao: 3600 },
        devedor,
        valor: { original: centsToDecimal(input.amountCents) },
        infoAdicionais: [{ nome: 'ref', valor: input.externalId }],
      });

      if (status < 200 || status >= 300) {
        throw new Error(`onlyup: cashIn falhou (${status}): ${JSON.stringify(json).slice(0, 300)}`);
      }

      const txid = String(json.txid ?? '');
      // OnlyUp usa "pixCopiaECola" (padrão BACEN); fallback para variações
      const copyPaste = String(json.pixCopiaECola ?? json.pixCopyPaste ?? json.brCode ?? '');

      if (!txid || !copyPaste) {
        throw new Error(`onlyup: cashIn resposta sem txid ou pixCopiaECola: ${JSON.stringify(json).slice(0, 300)}`);
      }

      return { providerRef: `in:${txid}`, copyPaste, gatewayFeeCents: null };
    },

    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      const { status, json } = await accountsPost(
        '/pix/payments/dict',
        {
          pixKey: input.pixKey,
          ...(input.recipientDocument ? { creditorDocument: input.recipientDocument.replace(/\D/g, '') } : {}),
          payment: { amount: centsToDecimal(input.amountCents) },
          ...(input.description ? { description: input.description } : {}),
          priority: input.recipientDocument ? 'HIGH' : 'NORM',
        },
        { 'x-idempotency-key': input.externalId },
      );

      if (status === 409) {
        // idempotência: já existe com essa chave
        return { providerRef: `out:${input.externalId}`, status: 'pending' };
      }

      if (status < 200 || status >= 300) {
        throw new Error(`onlyup: cashOut falhou (${status}): ${JSON.stringify(json).slice(0, 300)}`);
      }

      // 202 Accepted — assíncrono; status real vem via webhook
      return { providerRef: `out:${input.externalId}`, status: 'pending' };
    },

    async getBalance(): Promise<BalanceResult> {
      const json = await accountsGet('/accounts/balances/');
      const raw = json.balance ?? json.available ?? json.saldo ?? '0';
      return { availableCents: decimalToCents(raw) };
    },

    async decode(_copyPaste: string): Promise<DecodeResult> {
      throw new Error('onlyup: decode QR não suportado — use GGPix para decodificar');
    },

    async getTransaction(providerRef: string): Promise<ProviderTx> {
      // providerRef: "in:{txid}" para cash-in, "out:{externalId}" para cash-out
      const [prefix, ...rest] = providerRef.split(':');
      const id = rest.join(':');

      if (prefix === 'in') {
        const json = await pixGet(`/cob/${encodeURIComponent(id)}`);
        const valorObj = (json.valor ?? {}) as Record<string, unknown>;
        return {
          providerRef,
          type: 'PIX_IN',
          status: mapStatus(json.status),
          amountCents: decimalToCents(valorObj.original ?? valorObj.valor),
          gatewayFeeCents: null,
          netAmountCents: null,
          endToEndId: json.endToEndId != null ? String(json.endToEndId) : null,
          paidAt: json.pix != null ? String((json.pix as Record<string, unknown[]>)[0]?.horario ?? '') : null,
          counterparty: null,
        };
      }

      // "out:{externalId}"
      const json = await accountsGet(`/pix/payments/idempotencyKey/${encodeURIComponent(id)}`);
      return {
        providerRef,
        type: 'PIX_OUT',
        status: mapStatus(json.status),
        amountCents: decimalToCents(json.amount ?? json.valor),
        gatewayFeeCents: null,
        netAmountCents: null,
        endToEndId: json.endToEndId != null ? String(json.endToEndId) : null,
        paidAt: json.completedAt ?? json.finishedAt ?? null,
        counterparty: null,
      };
    },
  };
}
```

- [ ] **Step 4: Rodar testes**

```bash
npx vitest run src/lib/payments/onlyup/real.test.ts
```
Expected: 3 PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/payments/onlyup/real.ts src/lib/payments/onlyup/real.test.ts
git commit -m "feat(payments): onlyup PixProvider real — cashIn/cashOut/getBalance/getTransaction"
```

---

### Task 3: OnlyUp Mock

**Files:**
- Create: `src/lib/payments/onlyup/mock.ts`

**Interfaces:**
- Produces: `createMockOnlyUp(): PixProvider`

- [ ] **Step 1: Implementar mock (sem testes separados — coberto pelos testes de integração)**

```typescript
// src/lib/payments/onlyup/mock.ts
import type { PixProvider } from '../types';

/**
 * Mock determinístico do provedor OnlyUp. Sem rede.
 * Usado em dev/testes quando ONLYUP_CLIENT_ID não está definido.
 */
export function createMockOnlyUp(): PixProvider {
  let seq = 0;
  return {
    async cashIn(input) {
      seq += 1;
      return {
        providerRef: `in:mock-txid-${seq}`,
        copyPaste: `00020126...${input.externalId}`,
        gatewayFeeCents: null,
      };
    },
    async cashOut(input) {
      seq += 1;
      return { providerRef: `out:${input.externalId}`, status: 'pending' };
    },
    async getBalance() {
      return { availableCents: 1_000_000 };
    },
    async decode() {
      throw new Error('onlyup mock: decode não suportado');
    },
    async getTransaction(providerRef) {
      return {
        providerRef,
        type: 'PIX_IN',
        status: 'pending',
        amountCents: 10_000,
        gatewayFeeCents: null,
        netAmountCents: null,
        endToEndId: null,
        paidAt: null,
        counterparty: null,
      };
    },
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/payments/onlyup/mock.ts
git commit -m "feat(payments): onlyup mock determinístico para dev/testes"
```

---

### Task 4: OnlyUp Webhook (Route + Parser + Handler)

**Files:**
- Create: `src/lib/payments/onlyup/webhook.ts`
- Create: `src/lib/payments/onlyup/webhook-handler.ts`
- Create: `src/routes/api/webhook/onlyup.$token.ts`
- Test: `src/lib/payments/onlyup/webhook.test.ts`

**Interfaces:**
- Consumes: `processCobrancaWebhook` de `@/services/cobranca` (mesma lógica do GGPix)
- Consumes: `processTransferEvent` de `@/services/webhook`
- Produces: `validateOnlyUpHeader(...)` + `parseOnlyUpEvent(...)` em `webhook.ts`
- Produces: `handleOnlyUpWebhook(rawBody: string): Promise<Response>` em `webhook-handler.ts`

**Context sobre webhook OnlyUp:**

OnlyUp envia um header customizado configurado pelo desenvolvedor (nome e valor livres). A segurança é: só quem configurou o header sabe o nome e o valor esperados.

Para cash-in, OnlyUp segue o padrão BACEN (CBR PIX API):
```json
{
  "pix": [
    {
      "endToEndId": "E12345678202101010000000000000",
      "txid": "abc123def456",
      "valor": "10.50",
      "horario": "2021-01-01T12:00:00.000Z",
      "infoPagador": "ref:ext-id",
      "pagador": {
        "nome": "João da Silva",
        "cpf": "12345678900"
      }
    }
  ]
}
```

Para cash-out, o formato é provável (verificar com credenciais reais):
```json
{
  "id": "transfer-uuid",
  "idempotencyKey": "ext-id",
  "status": "CONCLUIDA",
  "endToEndId": "E...",
  "amount": "10.50"
}
```

O `externalId` que identificamos nosso registro: no cash-in, está em `infoPagador` (campo `ref:{externalId}`) ou em `txid` (que é o providerRef sem prefixo). No cash-out, está em `idempotencyKey`.

- [ ] **Step 1: Escrever testes falhando**

```typescript
// src/lib/payments/onlyup/webhook.test.ts
import { describe, it, expect } from 'vitest';
import { validateOnlyUpHeader, parseOnlyUpEvent } from './webhook';

describe('validateOnlyUpHeader', () => {
  it('aprova quando header correto está presente', () => {
    expect(validateOnlyUpHeader(
      { 'x-onlyup-secret': 'my-secret' },
      'x-onlyup-secret',
      'my-secret',
    )).toBe(true);
  });

  it('rejeita header ausente', () => {
    expect(validateOnlyUpHeader({}, 'x-onlyup-secret', 'my-secret')).toBe(false);
  });

  it('rejeita valor incorreto', () => {
    expect(validateOnlyUpHeader(
      { 'x-onlyup-secret': 'wrong' },
      'x-onlyup-secret',
      'my-secret',
    )).toBe(false);
  });
});

describe('parseOnlyUpEvent', () => {
  it('parseia evento cash-in (padrão BACEN)', () => {
    const body = JSON.stringify({
      pix: [{
        txid: 'abc123',
        endToEndId: 'E...',
        valor: '10.50',
        horario: '2024-01-01T12:00:00Z',
        infoPagador: 'ref:my-external-id',
        pagador: { nome: 'João', cpf: '12345678900' },
      }],
    });

    const event = parseOnlyUpEvent(body);
    expect(event).not.toBeNull();
    expect(event!.type).toBe('PIX_IN');
    expect(event!.externalId).toBe('my-external-id');
    expect(event!.providerRef).toBe('in:abc123');
    expect(event!.status).toBe('paid');
  });

  it('parseia evento cash-out', () => {
    const body = JSON.stringify({
      idempotencyKey: 'ext-456',
      status: 'CONCLUIDA',
      endToEndId: 'E999',
    });

    const event = parseOnlyUpEvent(body);
    expect(event).not.toBeNull();
    expect(event!.type).toBe('PIX_OUT');
    expect(event!.externalId).toBe('ext-456');
    expect(event!.status).toBe('paid');
  });

  it('retorna null em JSON inválido', () => {
    expect(parseOnlyUpEvent('not json')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar testes para confirmar falha**

```bash
npx vitest run src/lib/payments/onlyup/webhook.test.ts
```
Expected: FAIL — "Cannot find module './webhook'"

- [ ] **Step 3: Implementar webhook.ts**

```typescript
// src/lib/payments/onlyup/webhook.ts
import { timingSafeEqual } from 'node:crypto';
import type { TxStatus } from '../types';

export interface OnlyUpEvent {
  externalId: string;
  providerRef: string;
  type: 'PIX_IN' | 'PIX_OUT';
  status: TxStatus;
  endToEndId: string | null;
  counterparty: { name: string | null; document: string | null } | null;
}

function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'CONCLUIDA': return 'paid';
    case 'REMOVIDA_PELO_USUARIO_RECEBEDOR':
    case 'REMOVIDA_PELO_PSP': return 'canceled';
    case 'FALHA': return 'failed';
    default: return 'pending';
  }
}

/**
 * Valida o header customizado enviado pela OnlyUp.
 * Comparação em tempo constante para evitar timing attack.
 */
export function validateOnlyUpHeader(
  headers: Record<string, string | undefined>,
  headerName: string,
  expectedValue: string,
): boolean {
  const actual = headers[headerName.toLowerCase()] ?? '';
  if (!actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expectedValue);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Parseia evento webhook da OnlyUp.
 *
 * Cash-in: payload BACEN com campo `pix` (array). O externalId está em
 * `infoPagador` no formato "ref:{externalId}".
 *
 * Cash-out: payload com `idempotencyKey` (que é o externalId que enviamos).
 */
export function parseOnlyUpEvent(rawBody: string): OnlyUpEvent | null {
  let payload: Record<string, unknown> | null = null;
  try {
    payload = rawBody ? JSON.parse(rawBody) as Record<string, unknown> : null;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;

  // Cash-in: payload BACEN com campo "pix"
  if (Array.isArray(payload.pix) && payload.pix.length > 0) {
    const entry = payload.pix[0] as Record<string, unknown>;
    const txid = String(entry.txid ?? '');
    if (!txid) return null;

    // externalId embutido no infoPagador como "ref:{externalId}"
    const info = String(entry.infoPagador ?? '');
    const externalId = info.startsWith('ref:') ? info.slice(4) : txid;

    const pagador = entry.pagador as Record<string, unknown> | null | undefined;
    return {
      externalId,
      providerRef: `in:${txid}`,
      type: 'PIX_IN',
      status: 'paid', // webhook de cash-in só dispara quando o pagamento é confirmado
      endToEndId: entry.endToEndId != null ? String(entry.endToEndId) : null,
      counterparty: pagador ? {
        name: pagador.nome != null ? String(pagador.nome) : null,
        document: (pagador.cpf ?? pagador.cnpj) != null ? String(pagador.cpf ?? pagador.cnpj) : null,
      } : null,
    };
  }

  // Cash-out: payload com idempotencyKey
  const idempotencyKey = String(payload.idempotencyKey ?? '');
  if (idempotencyKey) {
    return {
      externalId: idempotencyKey,
      providerRef: `out:${idempotencyKey}`,
      type: 'PIX_OUT',
      status: mapStatus(payload.status),
      endToEndId: payload.endToEndId != null ? String(payload.endToEndId) : null,
      counterparty: null,
    };
  }

  return null;
}
```

- [ ] **Step 4: Rodar testes webhook.ts**

```bash
npx vitest run src/lib/payments/onlyup/webhook.test.ts
```
Expected: 5 PASS

- [ ] **Step 5: Implementar webhook-handler.ts**

```typescript
// src/lib/payments/onlyup/webhook-handler.ts
import { db } from '@/db/client';
import { processCobrancaWebhook } from '@/services/cobranca';
import { processTransferEvent } from '@/services/webhook';
import { NotFoundError } from '@/lib/errors';
import { parseOnlyUpEvent } from './webhook';

/**
 * Processa o corpo (já autenticado por header customizado na rota) de um webhook OnlyUp.
 * Mesma lógica do GGPix handler: PIX_IN → processCobrancaWebhook, PIX_OUT → processTransferEvent.
 * Sempre responde 200 para evitar retries infinitos.
 */
export async function handleOnlyUpWebhook(rawBody: string): Promise<Response> {
  const ev = parseOnlyUpEvent(rawBody);
  console.log('[onlyup-webhook]', {
    parsed: !!ev,
    externalId: ev?.externalId,
    type: ev?.type,
    status: ev?.status,
  });

  if (ev && ev.externalId) {
    const providerEventId = `${ev.providerRef || ev.externalId}:${ev.status}`;
    try {
      if (ev.type === 'PIX_IN') {
        const r = await processCobrancaWebhook(db, {
          providerEventId,
          externalId: ev.externalId,
          status: ev.status === 'paid' ? 'PAID' : ev.status,
          contraparte: ev.counterparty?.name ?? undefined,
        });
        if (r.creditedUserId) {
          const { pix } = await import('@/lib/payments/instance');
          const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
          await maybeAutoWithdraw(db, pix, r.creditedUserId);
        }
        try {
          const { resumeAfterPayment } = await import('@/services/flow/resume-payment');
          await resumeAfterPayment(db, ev.externalId);
        } catch (e) {
          console.error('[onlyup-webhook] resumeAfterPayment falhou', e);
        }
        try {
          const { fulfillPaidSale } = await import('@/services/funnels/funnel-fulfillment.service');
          await fulfillPaidSale(db, ev.externalId);
        } catch (e) {
          console.error('[onlyup-webhook] fulfillPaidSale falhou', e);
        }
      } else if (ev.status === 'paid' || ev.status === 'failed' || ev.status === 'canceled') {
        await processTransferEvent(db, {
          providerEventId,
          transacaoId: ev.externalId,
          status: ev.status === 'paid' ? 'success' : 'failed',
          providerRef: ev.providerRef || undefined,
        });
      }
    } catch (err) {
      if (!(err instanceof NotFoundError)) throw err;
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
```

- [ ] **Step 6: Implementar rota webhook**

```typescript
// src/routes/api/webhook/onlyup.$token.ts
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { validateOnlyUpHeader } from "@/lib/payments/onlyup/webhook";
import { handleOnlyUpWebhook } from "@/lib/payments/onlyup/webhook-handler";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da OnlyUp.
 *
 * Dupla defesa:
 *  1) Token no PATH (ONLYUP_WEBHOOK_TOKEN) — embutido na webhookUrl configurada.
 *  2) Header customizado (ONLYUP_WEBHOOK_HEADER_NAME + ONLYUP_WEBHOOK_HEADER_VALUE)
 *     — configurado no painel OnlyUp. Validado se ambas as envs estiverem setadas.
 *
 * Autentica e responde 200 para evitar retries da OnlyUp.
 */
export const Route = createFileRoute("/api/webhook/onlyup/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const unauthorized = (error: string) =>
          new Response(JSON.stringify({ error }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });

        const expectedToken = process.env.ONLYUP_WEBHOOK_TOKEN;
        if (!expectedToken || !safeEqual(params.token, expectedToken)) {
          return unauthorized("unauthorized");
        }

        const headerName = process.env.ONLYUP_WEBHOOK_HEADER_NAME;
        const headerValue = process.env.ONLYUP_WEBHOOK_HEADER_VALUE;
        if (headerName && headerValue) {
          const allHeaders: Record<string, string> = {};
          request.headers.forEach((v, k) => { allHeaders[k] = v; });
          if (!validateOnlyUpHeader(allHeaders, headerName, headerValue)) {
            return unauthorized("invalid header");
          }
        }

        const rawBody = await request.text();
        return handleOnlyUpWebhook(rawBody);
      },
    },
  },
});
```

- [ ] **Step 7: Rodar todos testes**

```bash
npx vitest run src/lib/payments/onlyup/
```
Expected: todos PASS

- [ ] **Step 8: Commit**

```bash
git add src/lib/payments/onlyup/webhook.ts src/lib/payments/onlyup/webhook.test.ts \
        src/lib/payments/onlyup/webhook-handler.ts \
        src/routes/api/webhook/onlyup.$token.ts
git commit -m "feat(payments): onlyup webhook — parser + handler + rota"
```

---

### Task 5: Atualizar instance.ts — OnlyUp como Primário

**Files:**
- Modify: `src/lib/payments/instance.ts`

**Interfaces:**
- Produces: `pix: PixProvider` (OnlyUp — todos os callers existentes continuam funcionando)
- Produces: `ggpix: PixProvider & TreasuryProvider` (GGPix — mantido para treasury + fallback)
- Produces: `getPixProvider(name: 'onlyup' | 'ggpix'): PixProvider` (hook para multi-wallet futuro)

- [ ] **Step 1: Ler arquivo atual antes de editar**

```bash
cat src/lib/payments/instance.ts
```

- [ ] **Step 2: Reescrever instance.ts**

```typescript
// src/lib/payments/instance.ts
import type { PixProvider, TreasuryProvider } from './types';
import { createRealGgpix } from './ggpix/real';
import { createMockGgpix } from './ggpix/mock';
import { createRealOnlyUp } from './onlyup/real';
import { createMockOnlyUp } from './onlyup/mock';
import { createOnlyUpAuth } from './onlyup/auth';

function buildGgpix(): PixProvider & TreasuryProvider {
  const apiKey = process.env.GGPIXAPI_API_KEY;
  if (!apiKey) return createMockGgpix();
  return createRealGgpix({
    baseUrl: process.env.GGPIXAPI_BASE_URL ?? 'https://ggpixapi.com/api/v1',
    apiKey,
    webhookUrl: `${process.env.APP_URL}/api/webhook/ggpix/${process.env.GGPIXAPI_WEBHOOK_TOKEN}`,
    proxyUrl: process.env.FIXIE_URL,
  });
}

function buildOnlyUp(): PixProvider {
  const clientId = process.env.ONLYUP_CLIENT_ID;
  const clientSecret = process.env.ONLYUP_CLIENT_SECRET;
  if (!clientId || !clientSecret) return createMockOnlyUp();

  const auth = createOnlyUpAuth({
    clientId,
    clientSecret,
    tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
    mtlsCert: process.env.ONLYUP_MTLS_CERT ?? '',
    mtlsKey: process.env.ONLYUP_MTLS_KEY ?? '',
  });

  return createRealOnlyUp({
    pixBaseUrl: process.env.ONLYUP_PIX_BASE_URL ?? 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: process.env.ONLYUP_ACCOUNTS_BASE_URL ?? 'https://accounts.onlyup.com.br/api/v2',
    pixKey: process.env.ONLYUP_PIX_KEY ?? '',
    auth,
  });
}

/** Provedor PIX primário (OnlyUp). Todos os call sites usam este. */
export const pix: PixProvider = buildOnlyUp();

/**
 * GGPix mantido como secundário. Também expõe TreasuryProvider (crypto).
 * Futuramente: usuário pode escolher carteira → getPixProvider('ggpix').
 */
export const ggpix: PixProvider & TreasuryProvider = buildGgpix();

/** TreasuryProvider (crypto BRL→USDT) — permanece no GGPix. */
export const treasury: TreasuryProvider = ggpix;

/** Hook para multi-carteira futura. Retorna o provedor pelo nome. */
export function getPixProvider(name: 'onlyup' | 'ggpix'): PixProvider {
  return name === 'ggpix' ? ggpix : pix;
}
```

- [ ] **Step 3: Verificar que TypeScript compila**

```bash
npx tsc --noEmit 2>&1 | head -30
```
Expected: 0 erros relacionados a payments/instance

- [ ] **Step 4: Commit**

```bash
git add src/lib/payments/instance.ts
git commit -m "feat(payments): onlyup como provedor PIX primário; ggpix mantido como secundário"
```

---

### Task 6: Atualizar treasury.functions.ts

**Files:**
- Modify: `src/lib/api/treasury.functions.ts`

O singleton `pix` agora é OnlyUp (não implementa TreasuryProvider). As funções de treasury devem usar `ggpix` explicitamente.

- [ ] **Step 1: Editar treasury.functions.ts**

Substituir todas as ocorrências de:
```typescript
const { pix } = await import('@/lib/payments/instance');
```
Por:
```typescript
const { ggpix: pix } = await import('@/lib/payments/instance');
```

Há 5 ocorrências: linhas 12, 21, 32, 44, 60.

- [ ] **Step 2: Verificar TypeScript**

```bash
npx tsc --noEmit 2>&1 | grep -i treasury | head -10
```
Expected: 0 erros

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/treasury.functions.ts
git commit -m "fix(treasury): usar ggpix para funções de crypto — onlyup não suporta TreasuryProvider"
```

---

### Task 7: DB Migration — Atualizar Default do Campo provider

**Files:**
- Create: `src/db/migrations/XXXX_onlyup_provider_default.sql`

O campo `provider` nas tabelas `cobrancas` e `transacoes` tem default `'ggpix'`. Registros existentes já têm `'ggpix'` armazenado. Novos registros criados com OnlyUp devem receber `'onlyup'`. Mudar o DEFAULT garante isso sem alterar nenhum call site.

- [ ] **Step 1: Verificar pasta de migrations e número da próxima migration**

```bash
ls src/db/migrations/ | tail -5
```

- [ ] **Step 2: Criar migration SQL**

Substituir `XXXX` pelo próximo número sequencial disponível:

```sql
-- src/db/migrations/XXXX_onlyup_provider_default.sql
ALTER TABLE cobrancas ALTER COLUMN provider SET DEFAULT 'onlyup';
ALTER TABLE transacoes ALTER COLUMN provider SET DEFAULT 'onlyup';
```

- [ ] **Step 3: Verificar se o projeto usa Drizzle Kit para gerar migrations ou manual**

```bash
cat package.json | jq '.scripts | to_entries[] | select(.key | test("migrat|drizzle"))'
```

Se Drizzle Kit: gerar via `npx drizzle-kit generate` depois de atualizar o schema em `cobrancas.ts` e `transacoes.ts`.

Se migrations manuais: o arquivo SQL acima é suficiente.

- [ ] **Step 4: Atualizar schema Drizzle (se Drizzle Kit)**

Em `src/db/schema/cobrancas.ts`, linha 20:
```typescript
// antes:
provider: text('provider').notNull().default('ggpix'),
// depois:
provider: text('provider').notNull().default('onlyup'),
```

Em `src/db/schema/transacoes.ts`, linha 23:
```typescript
// antes:
provider: text('provider').notNull().default('ggpix'),
// depois:
provider: text('provider').notNull().default('onlyup'),
```

- [ ] **Step 5: Rodar migration em desenvolvimento**

```bash
DATABASE_URL="$DATABASE_URL" npx tsx src/db/migrate.ts
```

- [ ] **Step 6: Confirmar migration aplicada**

```bash
DATABASE_URL="$DATABASE_URL" psql -c "\d cobrancas" 2>/dev/null | grep provider || echo "verificar manualmente no dashboard Neon"
```

- [ ] **Step 7: Commit**

```bash
git add src/db/migrations/ src/db/schema/cobrancas.ts src/db/schema/transacoes.ts
git commit -m "db: mudar default de provider de 'ggpix' para 'onlyup'"
```

---

### Task 8: Configurar Webhook OnlyUp (Setup Inicial)

**Files:**
- Nenhum arquivo de código — este task é operacional e deve ser executado uma vez com credenciais reais.

Antes de ir para produção, o webhook deve ser registrado na OnlyUp via API:

```bash
# Rodar com credenciais reais na env
TOKEN=$(curl -s -X POST https://api.pix.onlyup.com/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --cert $ONLYUP_MTLS_CERT_FILE --key $ONLYUP_MTLS_KEY_FILE \
  -d "grant_type=client_credentials&client_id=$ONLYUP_CLIENT_ID&client_secret=$ONLYUP_CLIENT_SECRET" \
  | jq -r '.access_token')

curl -s -X PUT "https://api.pix.onlyup.com.br/webhook/$ONLYUP_PIX_KEY" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"webhookUrl\": \"https://www.laranja.site/api/webhook/onlyup/$ONLYUP_WEBHOOK_TOKEN\"}"
```

- [ ] **Step 1: Definir env vars no Vercel**

```bash
# Env vars necessárias (adicionar via Vercel dashboard ou CLI):
# ONLYUP_CLIENT_ID         — client_id OAuth2
# ONLYUP_CLIENT_SECRET     — client_secret OAuth2
# ONLYUP_MTLS_CERT         — PEM do certificado MTLS (conteúdo, não path)
# ONLYUP_MTLS_KEY          — PEM da chave privada MTLS (conteúdo, não path)
# ONLYUP_PIX_KEY           — chave PIX do merchant (EVP/CPF/CNPJ/email)
# ONLYUP_PIX_BASE_URL      — opcional, default https://api.pix.onlyup.com.br
# ONLYUP_ACCOUNTS_BASE_URL — opcional, default https://accounts.onlyup.com.br/api/v2
# ONLYUP_WEBHOOK_TOKEN     — token aleatório no path do webhook
# ONLYUP_WEBHOOK_HEADER_NAME  — nome do header customizado configurado na OnlyUp
# ONLYUP_WEBHOOK_HEADER_VALUE — valor do header customizado
```

- [ ] **Step 2: Rodar script de registro de webhook (após deploy)**

Executar o curl acima em produção ou via npx tsx local com DATABASE_URL de prod.

- [ ] **Step 3: Verificar que OnlyUp retorna 200 na configuração do webhook**

- [ ] **Step 4: Testar disparo de pagamento real e confirmar que webhook chega**

Verificar logs no Vercel: `vercel logs --follow | grep onlyup-webhook`

---

## Self-Review

### Spec coverage check

| Requisito | Implementado em |
|-----------|----------------|
| Adicionar OnlyUp como provedor | Tasks 1, 2, 3 |
| Manter GGPix funcional | Task 5 (`ggpix` export preservado) |
| OnlyUp como primário (`pix` singleton) | Task 5 |
| Treasury (crypto) continua em GGPix | Task 6 |
| Webhook OnlyUp | Task 4 |
| Base para multi-carteira (`getPixProvider`) | Task 5 |
| DB `provider` field corretamente setado | Task 7 |

### Inconsistências e incertezas a verificar com credenciais reais

1. **Campo `pixCopiaECola` na resposta do `/cob`** — pode ser `pixCopyPaste`, `brCode`, ou outro nome. O code usa fallback (`json.pixCopiaECola ?? json.pixCopyPaste ?? json.brCode`).
2. **Campo `balance` na resposta de saldo** — pode ser `available`, `saldo`, ou outro. O code usa fallback.
3. **Formato do payload cash-out webhook** — `idempotencyKey` vs outro campo para identificar a transação.
4. **MTLS no token endpoint** — pode ser que apenas o token endpoint exija MTLS, e as demais chamadas usem só Bearer. Se as chamadas às APIs falharem com erros de certificado, remover MTLS das chamadas não-auth.
5. **`payment.amount` em cash-out** — pode ser `payment.valor`, `amount`, ou `value` no corpo. Verificar contra API real.

### Tipo consistency check

- `PixProvider` interface: todos os 5 métodos implementados em `real.ts` e `mock.ts` ✓
- `providerRef` prefixado (`in:`, `out:`) consistente em `real.ts`, `mock.ts` e `webhook.ts` ✓
- `TxStatus` valores: `paid`, `pending`, `failed`, `canceled` — usados consistentemente ✓

---

**Plan saved. Two execution options:**

**1. Subagent-Driven (recommended)** — Despacha subagente por task, revisão entre tasks, iteração rápida

**2. Inline Execution** — Executa tasks nesta sessão usando executing-plans, com checkpoints

**Qual abordagem?**
