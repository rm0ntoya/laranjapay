# Plano 3 (Receber — Cobrança PIX) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usuário cria uma cobrança PIX (valor + descrição), recebe QR code/copia-e-cola gerado pela bspay, acompanha status em tempo quase real, e o webhook da bspay credita o saldo automaticamente via `creditCashIn` (Plano 1) quando o pagador paga.

**Architecture:** Nova tabela `cobrancas` (status pending/paid/expired, taxa travada via `cashInFace`). Adapter real bspay (`src/lib/bspay/real.ts`) implementa `BspayClient` contra `https://api.bspay.co/v2` (OAuth2 client_credentials + cache de token), com fallback automático para `createMockBspay` enquanto não há credenciais bspay (`src/lib/bspay/instance.ts`). Webhook bspay protegido por token no path (`/api/webhooks/bspay/[token]`) + dedupe por `transactionId` em `webhookEventos`. Serviço `src/services/cobranca.ts` orquestra criação e processamento idempotente do webhook em uma única transação. UI em `app/app/receber/`.

**Tech Stack:** Next.js 16 App Router + TS, Drizzle ORM + postgres-js, Vitest 4, lib `qrcode` (renderização client-side de QR a partir do payload copia-e-cola EMV).

**Spec:** `docs/superpowers/specs/2026-06-13-receber-cobranca-pix-design.md`

---

## Task 1: Schema `cobrancas` + migração

**Files:**
- Create: `src/db/schema/cobrancas.ts`
- Modify: `src/db/schema/index.ts`
- Create (via drizzle-kit): `migrations/000X_*.sql`

- [ ] **Step 1: Criar `src/db/schema/cobrancas.ts`**

```ts
import { pgTable, uuid, bigint, text, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { transacoes } from './transacoes';

export const cobrancaStatus = pgEnum('cobranca_status', ['pending', 'paid', 'expired']);

export const cobrancas = pgTable('cobrancas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  // valor que o pagador paga (centavos)
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(),
  // taxa travada no momento da criação (fee-engine)
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),
  // preview do crédito líquido (valorBaseCents - taxaCents), travado junto
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),
  custoBspayCents: bigint('custo_bspay_cents', { mode: 'number' }).notNull().default(0),
  descricao: text('descricao'),
  bspayRef: text('bspay_ref'),
  // payload copia-e-cola (EMV) retornado pela bspay
  qrCode: text('qr_code'),
  status: cobrancaStatus('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('cobrancas_user_idx').on(t.userId, t.createdAt),
}));

export type Cobranca = typeof cobrancas.$inferSelect;
```

- [ ] **Step 2: Exportar do índice do schema**

In `src/db/schema/index.ts`, add a new line:

```ts
export * from './cobrancas';
```

(File becomes:)
```ts
export * from './users';
export * from './contas';
export * from './transacoes';
export * from './security';
export * from './kyc';
export * from './cobrancas';
```

- [ ] **Step 3: Gerar a migração**

Run: `corepack pnpm db:generate`
Expected: cria `migrations/000X_<nome>.sql` contendo `CREATE TYPE "cobranca_status"`, `CREATE TABLE "cobrancas"` com FKs para `users` e `transacoes`, e o índice `cobrancas_user_idx`. Verifique o arquivo gerado — não deve conter `DROP` em outras tabelas.

- [ ] **Step 4: Aplicar a migração no banco de teste e dev**

Run:
```bash
set -a && source .env.test && set +a && corepack pnpm db:migrate
set -a && source .env.local && set +a && corepack pnpm db:migrate
```
Expected: ambos imprimem "migrated" sem erro.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/cobrancas.ts src/db/schema/index.ts migrations/
git commit -m "feat(db): add cobrancas table (Plano 3 - cobrança PIX)"
```

---

## Task 2: Adapter real bspay — `src/lib/bspay/real.ts`

**Files:**
- Create: `src/lib/bspay/real.ts`
- Test: `src/lib/bspay/real.test.ts`

Contexto: `src/lib/bspay/types.ts` já define `BspayClient`, `CreateQrCodeInput`/`Result`, `MakePaymentInput`/`Result` (Plano 1, não mexer). `src/lib/bspay/mock.ts` é o mock existente (não mexer). Este adapter implementa o mesmo `BspayClient` contra a API real da bspay (`https://api.bspay.co/v2`):

- Token: `POST {baseUrl}/oauth/token`, header `Authorization: Basic base64(clientId:clientSecret)`, body `{ grant_type: 'client_credentials' }`. Resposta esperada `{ access_token, expires_in }`. Cacheado em memória, renovado quando faltam <30s para expirar.
- `createQrCode`: `POST {baseUrl}/pix/qrcode`, header `Authorization: Bearer {token}`, body `{ amount: (cents/100).toFixed(2), external_id, postbackUrl: cfg.postbackUrl, payerQuestion: description }`. Resposta: parsing defensivo de `transactionId`/`transaction_id`/`idTransaction` para `bspayRef`, e `qrcode`/`qr_code`/`copy_paste`/`pix_copy_paste` para `qrCode`/`copyPaste` (mesmo valor). Se nenhum campo de QR for encontrado, lança `Error`.
- `makePayment`: `POST {baseUrl}/pix/payment`, body `{ amount, external_id, description, creditParty: { key, keyType, name } }` (mapeado de `input.creditParty.pixKey`/`pixKeyType`/`name`). Resposta: `status: 'PAID'|'COMPLETED' -> 'accepted'`, senão `'rejected'`; `bspayRef` de `transactionId`/`transaction_id`.

- [ ] **Step 1: Escrever os testes (falhando)**

Create `src/lib/bspay/real.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { createRealBspay } from './real';

const cfg = {
  baseUrl: 'https://api.bspay.co/v2',
  clientId: 'client-abc',
  clientSecret: 'secret-xyz',
  postbackUrl: 'https://app.example/api/webhooks/bspay/tok123',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('createRealBspay - token handling', () => {
  it('fetches a token with Basic auth and reuses it across calls', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/oauth/token')) {
        return jsonResponse({ access_token: 'tok-1', expires_in: 3600, token_type: 'Bearer' });
      }
      return jsonResponse({ transactionId: 'tx-1', qrcode: '000201...copy-paste' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.createQrCode({ amountCents: 1500, externalId: 'cob-1', description: 'teste' });
    await client.createQrCode({ amountCents: 2000, externalId: 'cob-2', description: 'teste 2' });

    const tokenCalls = calls.filter((c) => c.url.endsWith('/oauth/token'));
    expect(tokenCalls).toHaveLength(1); // token reutilizado na segunda chamada

    const tokenHeaders = tokenCalls[0].init?.headers as Record<string, string>;
    const expectedAuth = `Basic ${Buffer.from('client-abc:secret-xyz').toString('base64')}`;
    expect(tokenHeaders['Authorization']).toBe(expectedAuth);
  });

  it('refreshes the token after it expires', async () => {
    let tokenCalls = 0;
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) {
        tokenCalls += 1;
        return jsonResponse({ access_token: `tok-${tokenCalls}`, expires_in: 0 }); // expira imediatamente
      }
      return jsonResponse({ transactionId: 'tx-1', qrcode: '000201...copy-paste' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.createQrCode({ amountCents: 1500, externalId: 'cob-1' });
    await client.createQrCode({ amountCents: 1500, externalId: 'cob-2' });

    expect(tokenCalls).toBe(2); // expirou entre as duas chamadas, renovou
  });
});

describe('createRealBspay - createQrCode', () => {
  function clientWith(qrResponseBody: unknown) {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse(qrResponseBody);
    });
    return createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
  }

  it('sends amount in reais (cents/100) and maps qrcode field', async () => {
    let captured: RequestInit | undefined;
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      captured = init;
      return jsonResponse({ transactionId: 'tx-9', qrcode: '000201-copy-paste-9' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.createQrCode({ amountCents: 1550, externalId: 'cob-9', description: 'pedido #9' });

    const body = JSON.parse(captured?.body as string);
    expect(body.amount).toBe('15.50');
    expect(body.external_id).toBe('cob-9');
    expect(body.postbackUrl).toBe(cfg.postbackUrl);
    expect(body.payerQuestion).toBe('pedido #9');
    expect(result).toEqual({ bspayRef: 'tx-9', qrCode: '000201-copy-paste-9', copyPaste: '000201-copy-paste-9' });
  });

  it('falls back to transaction_id / copy_paste field name variants', async () => {
    const client = clientWith({ transaction_id: 'tx-alt', copy_paste: 'copy-alt' });
    const result = await client.createQrCode({ amountCents: 1000, externalId: 'cob-alt' });
    expect(result).toEqual({ bspayRef: 'tx-alt', qrCode: 'copy-alt', copyPaste: 'copy-alt' });
  });

  it('throws when no recognizable QR field is present', async () => {
    const client = clientWith({ transactionId: 'tx-no-qr', status: 'ok' });
    await expect(client.createQrCode({ amountCents: 1000, externalId: 'cob-no-qr' })).rejects.toThrow(/QR/i);
  });
});

describe('createRealBspay - makePayment', () => {
  it('maps PAID status to accepted', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      const body = JSON.parse(init?.body as string);
      expect(body.amount).toBe('100.00');
      expect(body.creditParty).toEqual({ key: 'user@pix.com', keyType: 'EMAIL', name: 'Fulano' });
      return jsonResponse({ transactionId: 'tx-pay-1', status: 'PAID' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 10000, externalId: 'out-1',
      creditParty: { pixKey: 'user@pix.com', pixKeyType: 'EMAIL', name: 'Fulano' },
    });
    expect(result).toEqual({ bspayRef: 'tx-pay-1', status: 'accepted' });
  });

  it('maps non-PAID status to rejected', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse({ transaction_id: 'tx-pay-2', status: 'FAILED' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 5000, externalId: 'out-2',
      creditParty: { pixKey: '12345678900', pixKeyType: 'CPF', name: 'Ciclano' },
    });
    expect(result).toEqual({ bspayRef: 'tx-pay-2', status: 'rejected' });
  });
});
```

- [ ] **Step 2: Rodar os testes para confirmar falha**

Run: `corepack pnpm test src/lib/bspay/real.test.ts`
Expected: FAIL — `Cannot find module './real'` (arquivo não existe).

- [ ] **Step 3: Implementar `src/lib/bspay/real.ts`**

```ts
import type { BspayClient, CreateQrCodeInput, CreateQrCodeResult, MakePaymentInput, MakePaymentResult } from './types';

export interface RealBspayConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  postbackUrl: string;
  fetchImpl?: typeof fetch;
}

interface TokenCache {
  accessToken: string;
  expiresAtMs: number;
}

const TOKEN_REFRESH_MARGIN_MS = 30_000;

export function createRealBspay(cfg: RealBspayConfig): BspayClient {
  const doFetch = cfg.fetchImpl ?? fetch;
  let tokenCache: TokenCache | null = null;

  async function getToken(): Promise<string> {
    if (tokenCache && Date.now() < tokenCache.expiresAtMs - TOKEN_REFRESH_MARGIN_MS) {
      return tokenCache.accessToken;
    }
    const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
    const res = await doFetch(`${cfg.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'content-type': 'application/json' },
      body: JSON.stringify({ grant_type: 'client_credentials' }),
    });
    if (!res.ok) throw new Error(`bspay: falha ao obter token de acesso (${res.status})`);
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error('bspay: resposta de oauth/token sem access_token');
    tokenCache = { accessToken: body.access_token, expiresAtMs: Date.now() + (body.expires_in ?? 0) * 1000 };
    return tokenCache.accessToken;
  }

  async function authedFetch(path: string, body: unknown): Promise<Record<string, unknown>> {
    const token = await getToken();
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`bspay: requisição para ${path} falhou (${res.status})`);
    return (await res.json()) as Record<string, unknown>;
  }

  return {
    async createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult> {
      const body = await authedFetch('/pix/qrcode', {
        amount: (input.amountCents / 100).toFixed(2),
        external_id: input.externalId,
        postbackUrl: cfg.postbackUrl,
        payerQuestion: input.description,
      });
      const bspayRef = String(body.transactionId ?? body.transaction_id ?? body.idTransaction ?? '');
      const qr = body.qrcode ?? body.qr_code ?? body.copy_paste ?? body.pix_copy_paste;
      if (!bspayRef || typeof qr !== 'string' || qr.length === 0) {
        throw new Error('bspay: resposta de createQrCode sem campo de QR code reconhecido');
      }
      return { bspayRef, qrCode: qr, copyPaste: qr };
    },

    async makePayment(input: MakePaymentInput): Promise<MakePaymentResult> {
      const body = await authedFetch('/pix/payment', {
        amount: (input.amountCents / 100).toFixed(2),
        external_id: input.externalId,
        description: input.description,
        creditParty: {
          key: input.creditParty.pixKey,
          keyType: input.creditParty.pixKeyType,
          name: input.creditParty.name,
        },
      });
      const bspayRef = String(body.transactionId ?? body.transaction_id ?? '');
      const status = body.status === 'PAID' || body.status === 'COMPLETED' ? 'accepted' : 'rejected';
      return { bspayRef, status };
    },
  };
}
```

- [ ] **Step 4: Rodar os testes para confirmar sucesso**

Run: `corepack pnpm test src/lib/bspay/real.test.ts`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add src/lib/bspay/real.ts src/lib/bspay/real.test.ts
git commit -m "feat(bspay): real adapter (oauth token cache, createQrCode, makePayment)"
```

---

## Task 3: Seleção do client bspay — `src/lib/bspay/instance.ts`

**Files:**
- Create: `src/lib/bspay/instance.ts`
- Modify: `.env.local`, `.env.test` (apenas comentário/placeholder — sem credenciais reais ainda)

Contexto: enquanto a conta bspay do usuário não está aprovada, não há `BSPAY_CLIENT_ID`/`BSPAY_CLIENT_SECRET` — o app deve cair automaticamente no mock (`createMockBspay`), igual ao comportamento atual. Quando as credenciais chegarem, bastará setar as env vars.

- [ ] **Step 1: Criar `src/lib/bspay/instance.ts`**

```ts
import { createMockBspay } from './mock';
import { createRealBspay } from './real';
import type { BspayClient } from './types';

const hasRealCreds = !!(process.env.BSPAY_CLIENT_ID && process.env.BSPAY_CLIENT_SECRET);

export const bspay: BspayClient = hasRealCreds
  ? createRealBspay({
      baseUrl: process.env.BSPAY_BASE_URL ?? 'https://api.bspay.co/v2',
      clientId: process.env.BSPAY_CLIENT_ID!,
      clientSecret: process.env.BSPAY_CLIENT_SECRET!,
      postbackUrl: `${process.env.APP_URL}/api/webhooks/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}`,
    })
  : createMockBspay();
```

- [ ] **Step 2: Adicionar env vars (placeholders) em `.env.local` e `.env.test`**

In `.env.local`, append (after the DIDIT_* lines):

```
BSPAY_BASE_URL=https://api.bspay.co/v2
BSPAY_WEBHOOK_TOKEN=dev-bspay-webhook-token-change-me
```

(`BSPAY_CLIENT_ID`/`BSPAY_CLIENT_SECRET` ficam de fora — ausência ativa o mock.)

In `.env.test`, append:

```
BSPAY_BASE_URL=https://api.bspay.co/v2
BSPAY_WEBHOOK_TOKEN=test-bspay-webhook-token
```

- [ ] **Step 3: Verificar que o projeto continua compilando**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros novos relacionados a `src/lib/bspay/instance.ts`.

- [ ] **Step 4: Commit**

```bash
git add src/lib/bspay/instance.ts
git commit -m "feat(bspay): select real adapter when credentials present, else mock"
```

(`.env.local`/`.env.test` são gitignored — não entram no commit.)

---

## Task 4: Serviço `src/services/cobranca.ts`

**Files:**
- Create: `src/services/cobranca.ts`
- Test: `src/services/cobranca.test.ts`

Contexto — funções existentes que este serviço usa (não modificar):
- `cashInFace(valueCents, schedule): { payerPaysCents, feeCents, netCreditCents }` em `src/domain/fee/fee-engine.ts`.
- `DEFAULT_FEE_CONFIG.cashIn: FeeSchedule` em `src/domain/fee/fee-config.ts`.
- `creditCashIn(db, { userId, idempotencyKey, valorBaseCents, taxaCents, custoBspayCents, contraparte?, bspayRef? })` em `src/services/ledger.ts` — `AnyDb`-typed, funciona dentro de `db.transaction`.
- `NotFoundError` em `src/lib/errors.ts`.
- `webhookEventos` table (`providerEventId` PK) em `src/db/schema/transacoes.ts`.
- `cobrancas` table (Task 1).
- `BspayClient` em `src/lib/bspay/types.ts`.

- [ ] **Step 1: Escrever os testes (falhando)**

Create `src/services/cobranca.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { cobrancas } from '@/src/db/schema';
import { getSaldo } from '@/src/services/ledger';
import { criarCobranca, getCobranca, processCobrancaWebhook } from './cobranca';
import { createMockBspay } from '@/src/lib/bspay/mock';
import { NotFoundError } from '@/src/lib/errors';

const POSTBACK = 'https://app.example/api/webhooks/bspay/tok';

describe('criarCobranca', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('locks fee/net values via cashInFace and stores qrCode from bspay', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();

    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, descricao: 'Pedido #1', postbackUrl: POSTBACK });

    expect(cob.valorBaseCents).toBe(10000);
    expect(cob.taxaCents).toBe(250); // 2% + 50 centavos (DEFAULT_FEE_CONFIG.cashIn)
    expect(cob.liquidoCents).toBe(9750);
    expect(cob.status).toBe('pending');
    expect(cob.qrCode).toMatch(/^QR\(10000\)$/);
    expect(cob.bspayRef).toMatch(/^mock-qr-/);
    expect(cob.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects non-positive amounts', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    await expect(criarCobranca(testDb, bspay, { userId: user.id, valorCents: 0, postbackUrl: POSTBACK }))
      .rejects.toThrow();
  });
});

describe('getCobranca', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns null when the cobrança belongs to another user', async () => {
    const { user: owner } = await createUser({ saldo: 0 });
    const { user: other } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: owner.id, valorCents: 5000, postbackUrl: POSTBACK });

    expect(await getCobranca(testDb, { id: cob.id, userId: owner.id })).not.toBeNull();
    expect(await getCobranca(testDb, { id: cob.id, userId: other.id })).toBeNull();
  });
});

describe('processCobrancaWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits the user and marks the cobrança as paid', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const result = await processCobrancaWebhook(testDb, {
      providerEventId: 'bspay-evt-1', externalId: cob.id, status: 'PAID', contraparte: 'Pagador Teste',
    });
    expect(result.processed).toBe(true);

    expect(await getSaldo(testDb, user.id)).toBe(9750);

    const [updated] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(updated.status).toBe('paid');
    expect(updated.paidAt).not.toBeNull();
    expect(updated.transacaoId).not.toBeNull();
  });

  it('is idempotent for repeated provider events', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const ev = { providerEventId: 'bspay-evt-2', externalId: cob.id, status: 'PAID' as const };
    await processCobrancaWebhook(testDb, ev);
    const second = await processCobrancaWebhook(testDb, ev);

    expect(second.processed).toBe(false);
    expect(await getSaldo(testDb, user.id)).toBe(9750);
  });

  it('is a no-op (but acked) for non-PAID statuses', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const result = await processCobrancaWebhook(testDb, { providerEventId: 'bspay-evt-3', externalId: cob.id, status: 'WAITING' });
    expect(result.processed).toBe(true);
    expect(await getSaldo(testDb, user.id)).toBe(0);

    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('pending');
  });

  it('throws NotFoundError when externalId does not match any cobrança', async () => {
    await expect(processCobrancaWebhook(testDb, { providerEventId: 'bspay-evt-4', externalId: 'does-not-exist', status: 'PAID' }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});
```

- [ ] **Step 2: Rodar os testes para confirmar falha**

Run: `corepack pnpm test src/services/cobranca.test.ts`
Expected: FAIL — `Cannot find module './cobranca'`.

- [ ] **Step 3: Implementar `src/services/cobranca.ts`**

```ts
import { eq, and } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import type { BspayClient } from '@/src/lib/bspay/types';
import { cobrancas, type Cobranca } from '@/src/db/schema';
import { webhookEventos } from '@/src/db/schema';
import { cashInFace } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';
import { creditCashIn } from '@/src/services/ledger';
import { NotFoundError, DomainError } from '@/src/lib/errors';

const COBRANCA_TTL_MS = 30 * 60 * 1000;

export interface CriarCobrancaInput {
  userId: string;
  valorCents: number;
  descricao?: string;
  postbackUrl: string;
}

export async function criarCobranca(db: DB, bspay: BspayClient, input: CriarCobrancaInput): Promise<Cobranca> {
  if (!Number.isInteger(input.valorCents) || input.valorCents <= 0) {
    throw new DomainError('valor da cobrança deve ser positivo', 'INVALID_AMOUNT');
  }
  const { feeCents, netCreditCents } = cashInFace(input.valorCents, DEFAULT_FEE_CONFIG.cashIn);

  const [cob] = await db.insert(cobrancas).values({
    userId: input.userId,
    valorBaseCents: input.valorCents,
    taxaCents: feeCents,
    liquidoCents: netCreditCents,
    descricao: input.descricao,
    status: 'pending',
    expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
  }).returning();

  const qr = await bspay.createQrCode({
    amountCents: input.valorCents,
    externalId: cob.id,
    description: input.descricao,
  });

  const [updated] = await db.update(cobrancas)
    .set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return updated;
}

export async function getCobranca(db: DB, args: { id: string; userId: string }): Promise<Cobranca | null> {
  const [row] = await db.select().from(cobrancas)
    .where(and(eq(cobrancas.id, args.id), eq(cobrancas.userId, args.userId)));
  return row ?? null;
}

export async function retryCobrancaQrCode(db: DB, bspay: BspayClient, args: { id: string; userId: string }): Promise<Cobranca> {
  const cob = await getCobranca(db, args);
  if (!cob) throw new NotFoundError('cobrança não encontrada');
  if (cob.status !== 'pending') throw new DomainError('cobrança não está pendente', 'INVALID_STATE');

  const qr = await bspay.createQrCode({
    amountCents: cob.valorBaseCents,
    externalId: cob.id,
    description: cob.descricao ?? undefined,
  });

  const [updated] = await db.update(cobrancas)
    .set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return updated;
}

export interface CobrancaWebhookEvent {
  providerEventId: string;
  externalId: string;
  status: string;
  contraparte?: string;
}

export async function processCobrancaWebhook(db: DB, ev: CobrancaWebhookEvent): Promise<{ processed: boolean }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    if (ev.status !== 'PAID') return { processed: true };

    const [cob] = await tx.select().from(cobrancas).where(eq(cobrancas.id, ev.externalId));
    if (!cob) throw new NotFoundError('cobrança não encontrada');
    if (cob.status === 'paid') return { processed: true };

    const inserted = await creditCashIn(tx, {
      userId: cob.userId,
      idempotencyKey: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      custoBspayCents: cob.custoBspayCents,
      contraparte: ev.contraparte,
      bspayRef: ev.providerEventId,
    });

    const [tx_] = await tx.select().from((await import('@/src/db/schema')).transacoes)
      .where(eq((await import('@/src/db/schema')).transacoes.idempotencyKey, cob.id));

    void inserted;
    await tx.update(cobrancas)
      .set({ status: 'paid', paidAt: new Date(), transacaoId: tx_.id })
      .where(eq(cobrancas.id, cob.id));

    return { processed: true };
  });
}
```

- [ ] **Step 4: Limpar imports dinâmicos — usar import estático de `transacoes`**

The dynamic `await import('@/src/db/schema')` above is a placeholder smell — replace it with a static import. Edit `src/services/cobranca.ts`:

Change the import line:
```ts
import { cobrancas, type Cobranca } from '@/src/db/schema';
import { webhookEventos } from '@/src/db/schema';
```
to:
```ts
import { cobrancas, transacoes, webhookEventos, type Cobranca } from '@/src/db/schema';
```

And replace the body of `processCobrancaWebhook` from `const inserted = await creditCashIn(...)` onward with:

```ts
    await creditCashIn(tx, {
      userId: cob.userId,
      idempotencyKey: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      custoBspayCents: cob.custoBspayCents,
      contraparte: ev.contraparte,
      bspayRef: ev.providerEventId,
    });

    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes)
      .where(eq(transacoes.idempotencyKey, cob.id));

    await tx.update(cobrancas)
      .set({ status: 'paid', paidAt: new Date(), transacaoId: createdTx.id })
      .where(eq(cobrancas.id, cob.id));

    return { processed: true };
  });
}
```

The full final file:

```ts
import { eq, and } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import type { BspayClient } from '@/src/lib/bspay/types';
import { cobrancas, transacoes, webhookEventos, type Cobranca } from '@/src/db/schema';
import { cashInFace } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';
import { creditCashIn } from '@/src/services/ledger';
import { NotFoundError, DomainError } from '@/src/lib/errors';

const COBRANCA_TTL_MS = 30 * 60 * 1000;

export interface CriarCobrancaInput {
  userId: string;
  valorCents: number;
  descricao?: string;
  postbackUrl: string;
}

export async function criarCobranca(db: DB, bspay: BspayClient, input: CriarCobrancaInput): Promise<Cobranca> {
  if (!Number.isInteger(input.valorCents) || input.valorCents <= 0) {
    throw new DomainError('valor da cobrança deve ser positivo', 'INVALID_AMOUNT');
  }
  const { feeCents, netCreditCents } = cashInFace(input.valorCents, DEFAULT_FEE_CONFIG.cashIn);

  const [cob] = await db.insert(cobrancas).values({
    userId: input.userId,
    valorBaseCents: input.valorCents,
    taxaCents: feeCents,
    liquidoCents: netCreditCents,
    descricao: input.descricao,
    status: 'pending',
    expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
  }).returning();

  const qr = await bspay.createQrCode({
    amountCents: input.valorCents,
    externalId: cob.id,
    description: input.descricao,
  });

  const [updated] = await db.update(cobrancas)
    .set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return updated;
}

export async function getCobranca(db: DB, args: { id: string; userId: string }): Promise<Cobranca | null> {
  const [row] = await db.select().from(cobrancas)
    .where(and(eq(cobrancas.id, args.id), eq(cobrancas.userId, args.userId)));
  return row ?? null;
}

export async function retryCobrancaQrCode(db: DB, bspay: BspayClient, args: { id: string; userId: string }): Promise<Cobranca> {
  const cob = await getCobranca(db, args);
  if (!cob) throw new NotFoundError('cobrança não encontrada');
  if (cob.status !== 'pending') throw new DomainError('cobrança não está pendente', 'INVALID_STATE');

  const qr = await bspay.createQrCode({
    amountCents: cob.valorBaseCents,
    externalId: cob.id,
    description: cob.descricao ?? undefined,
  });

  const [updated] = await db.update(cobrancas)
    .set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return updated;
}

export interface CobrancaWebhookEvent {
  providerEventId: string;
  externalId: string;
  status: string;
  contraparte?: string;
}

export async function processCobrancaWebhook(db: DB, ev: CobrancaWebhookEvent): Promise<{ processed: boolean }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    if (ev.status !== 'PAID') return { processed: true };

    const [cob] = await tx.select().from(cobrancas).where(eq(cobrancas.id, ev.externalId));
    if (!cob) throw new NotFoundError('cobrança não encontrada');
    if (cob.status === 'paid') return { processed: true };

    await creditCashIn(tx, {
      userId: cob.userId,
      idempotencyKey: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      custoBspayCents: cob.custoBspayCents,
      contraparte: ev.contraparte,
      bspayRef: ev.providerEventId,
    });

    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes)
      .where(eq(transacoes.idempotencyKey, cob.id));

    await tx.update(cobrancas)
      .set({ status: 'paid', paidAt: new Date(), transacaoId: createdTx.id })
      .where(eq(cobrancas.id, cob.id));

    return { processed: true };
  });
}
```

- [ ] **Step 5: Rodar os testes para confirmar sucesso**

Run: `corepack pnpm test src/services/cobranca.test.ts`
Expected: PASS (7 testes).

- [ ] **Step 6: Commit**

```bash
git add src/services/cobranca.ts src/services/cobranca.test.ts
git commit -m "feat(cobranca): criarCobranca/getCobranca/processCobrancaWebhook service"
```

---

## Task 5: Rota `POST /api/cobrancas` (criar cobrança)

**Files:**
- Create: `app/api/cobrancas/route.ts`
- Test: `app/api/cobrancas/route.test.ts`

Contexto: padrão de rota autenticada já usado em `app/api/kyc/start/route.ts` (`requireUserId()` + 401 se falhar). `bspay` vem de `src/lib/bspay/instance.ts` (Task 3). `postbackUrl` = `${APP_URL}/api/webhooks/bspay/${BSPAY_WEBHOOK_TOKEN}`.

- [ ] **Step 1: Escrever o teste (falhando)**

Create `app/api/cobrancas/route.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/bspay/instance', () => ({
  bspay: {
    async createQrCode(input: { amountCents: number; externalId: string }) {
      return { bspayRef: `mock-qr-${input.externalId}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment() {
      throw new Error('not used in this test');
    },
  },
}));

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { POST } from './route';

describe('POST /api/cobrancas', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const req = new Request('http://localhost/api/cobrancas', { method: 'POST', body: JSON.stringify({ valorCents: 1000 }) });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('creates a cobrança and returns the qr code', async () => {
    const { user } = await createUser({ saldo: 0 });
    sessionStore.userId = user.id;

    const req = new Request('http://localhost/api/cobrancas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valorCents: 10000, descricao: 'Pedido #1' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.valorBaseCents).toBe(10000);
    expect(body.taxaCents).toBe(250);
    expect(body.liquidoCents).toBe(9750);
    expect(body.status).toBe('pending');
    expect(body.qrCode).toContain('QR(10000)');
  });

  it('returns 400 for invalid valorCents', async () => {
    const { user } = await createUser({ saldo: 0 });
    sessionStore.userId = user.id;

    const req = new Request('http://localhost/api/cobrancas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valorCents: 0 }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar o teste para confirmar falha**

Run: `corepack pnpm test app/api/cobrancas/route.test.ts`
Expected: FAIL — `Cannot find module './route'`.

- [ ] **Step 3: Implementar `app/api/cobrancas/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { bspay } from '@/src/lib/bspay/instance';
import { requireUserId } from '@/src/lib/session';
import { criarCobranca } from '@/src/services/cobranca';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const valorCents = Number(payload?.valorCents);
  const descricao = typeof payload?.descricao === 'string' ? payload.descricao : undefined;

  if (!Number.isInteger(valorCents) || valorCents <= 0) {
    return NextResponse.json({ error: 'valorCents deve ser um inteiro positivo' }, { status: 400 });
  }

  const postbackUrl = `${process.env.APP_URL}/api/webhooks/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}`;

  try {
    const cob = await criarCobranca(db, bspay, { userId, valorCents, descricao, postbackUrl });
    return NextResponse.json({
      id: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      liquidoCents: cob.liquidoCents,
      qrCode: cob.qrCode,
      status: cob.status,
      expiresAt: cob.expiresAt,
    }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
```

- [ ] **Step 4: Rodar o teste para confirmar sucesso**

Run: `corepack pnpm test app/api/cobrancas/route.test.ts`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add app/api/cobrancas/route.ts app/api/cobrancas/route.test.ts
git commit -m "feat(api): POST /api/cobrancas creates a cobrança PIX"
```

---

## Task 6: Rotas `GET /api/cobrancas/[id]` e `POST /api/cobrancas/[id]/retry`

**Files:**
- Create: `app/api/cobrancas/[id]/route.ts`
- Create: `app/api/cobrancas/[id]/retry/route.ts`
- Test: `app/api/cobrancas/[id]/route.test.ts`

Next.js 16 App Router: o segundo argumento do handler é `{ params: Promise<{ id: string }> }`.

- [ ] **Step 1: Escrever o teste (falhando)**

Create `app/api/cobrancas/[id]/route.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/bspay/instance', () => ({
  bspay: {
    async createQrCode(input: { amountCents: number; externalId: string }) {
      return { bspayRef: `mock-qr-${input.externalId}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment() { throw new Error('not used'); },
  },
}));

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { criarCobranca } from '@/src/services/cobranca';
import { bspay } from '@/src/lib/bspay/instance';
import { GET } from './route';
import { POST as retry } from './retry/route';

describe('GET /api/cobrancas/[id]', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://localhost/api/cobrancas/x'), { params: Promise.resolve({ id: 'x' }) });
    expect(res.status).toBe(401);
  });

  it('returns 404 for a cobrança belonging to another user', async () => {
    const { user: owner } = await createUser({ saldo: 0 });
    const { user: other } = await createUser({ saldo: 0 });
    const cob = await criarCobranca(testDb, bspay, { userId: owner.id, valorCents: 5000, postbackUrl: 'http://x/webhook' });

    sessionStore.userId = other.id;
    const res = await GET(new Request('http://localhost/api/cobrancas/' + cob.id), { params: Promise.resolve({ id: cob.id }) });
    expect(res.status).toBe(404);
  });

  it('returns the cobrança status for its owner', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 5000, postbackUrl: 'http://x/webhook' });

    sessionStore.userId = user.id;
    const res = await GET(new Request('http://localhost/api/cobrancas/' + cob.id), { params: Promise.resolve({ id: cob.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(cob.id);
    expect(body.status).toBe('pending');
    expect(body.qrCode).toBe(cob.qrCode);
  });
});

describe('POST /api/cobrancas/[id]/retry', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('regenerates the qr code for a pending cobrança', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 5000, postbackUrl: 'http://x/webhook' });

    sessionStore.userId = user.id;
    const res = await retry(new Request('http://localhost/api/cobrancas/' + cob.id + '/retry', { method: 'POST' }), { params: Promise.resolve({ id: cob.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.qrCode).toBe(cob.qrCode); // mock é determinístico para o mesmo externalId
  });

  it('returns 404 for a non-existent cobrança', async () => {
    const { user } = await createUser({ saldo: 0 });
    sessionStore.userId = user.id;
    const res = await retry(new Request('http://localhost/api/cobrancas/does-not-exist/retry', { method: 'POST' }), { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000000' }) });
    expect(res.status).toBe(404);
  });
});
```

- [ ] **Step 2: Rodar os testes para confirmar falha**

Run: `corepack pnpm test "app/api/cobrancas/[id]/route.test.ts"`
Expected: FAIL — módulos `./route` e `./retry/route` não existem.

- [ ] **Step 3: Implementar `app/api/cobrancas/[id]/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { getCobranca } from '@/src/services/cobranca';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  const cob = await getCobranca(db, { id, userId });
  if (!cob) return NextResponse.json({ error: 'não encontrada' }, { status: 404 });

  return NextResponse.json({
    id: cob.id,
    status: cob.status,
    valorBaseCents: cob.valorBaseCents,
    taxaCents: cob.taxaCents,
    liquidoCents: cob.liquidoCents,
    qrCode: cob.qrCode,
    expiresAt: cob.expiresAt,
    paidAt: cob.paidAt,
  });
}
```

- [ ] **Step 4: Implementar `app/api/cobrancas/[id]/retry/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { bspay } from '@/src/lib/bspay/instance';
import { requireUserId } from '@/src/lib/session';
import { retryCobrancaQrCode } from '@/src/services/cobranca';
import { DomainError, NotFoundError } from '@/src/lib/errors';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;

  try {
    const cob = await retryCobrancaQrCode(db, bspay, { id, userId });
    return NextResponse.json({
      id: cob.id,
      status: cob.status,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      liquidoCents: cob.liquidoCents,
      qrCode: cob.qrCode,
      expiresAt: cob.expiresAt,
      paidAt: cob.paidAt,
    });
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ error: err.message }, { status: 404 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 409 });
    throw err;
  }
}
```

- [ ] **Step 5: Rodar os testes para confirmar sucesso**

Run: `corepack pnpm test "app/api/cobrancas/[id]/route.test.ts"`
Expected: PASS (5 testes).

- [ ] **Step 6: Commit**

```bash
git add "app/api/cobrancas/[id]/route.ts" "app/api/cobrancas/[id]/route.test.ts" "app/api/cobrancas/[id]/retry/route.ts"
git commit -m "feat(api): GET /api/cobrancas/[id] status + POST retry QR code"
```

---

## Task 7: Webhook bspay — `POST /api/webhooks/bspay/[token]`

**Files:**
- Create: `app/api/webhooks/bspay/[token]/route.ts`
- Test: `app/api/webhooks/bspay/[token]/route.test.ts`

Contexto: bspay não documenta assinatura de webhook. Proteção = token secreto no path (`BSPAY_WEBHOOK_TOKEN`, já em `.env.local`/`.env.test` desde a Task 3). Payload real (confirmado pela doc bspay):

```json
{ "requestBody": { "transactionType": "RECEIVEPIX", "transactionId": "...", "external_id": "<cobranca-id>", "amount": 15.0, "paymentType": "PIX", "status": "PAID", "creditParty": { "name": "...", "email": "...", "taxId": "..." } } }
```

- [ ] **Step 1: Escrever o teste (falhando)**

Create `app/api/webhooks/bspay/[token]/route.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { criarCobranca } from '@/src/services/cobranca';
import { createMockBspay } from '@/src/lib/bspay/mock';
import { getSaldo } from '@/src/services/ledger';
import { cobrancas } from '@/src/db/schema';
import { POST } from './route';

const TOKEN = process.env.BSPAY_WEBHOOK_TOKEN!;

function webhookRequest(token: string, body: unknown) {
  return new Request(`http://localhost/api/webhooks/bspay/${token}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

describe('POST /api/webhooks/bspay/[token]', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns 404 for an invalid token', async () => {
    const res = await POST(webhookRequest('wrong-token', {}), { params: Promise.resolve({ token: 'wrong-token' }) });
    expect(res.status).toBe(404);
  });

  it('credits the user when status is PAID', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: 'http://x/webhook' });

    const body = {
      requestBody: {
        transactionType: 'RECEIVEPIX',
        transactionId: 'tx-bspay-1',
        external_id: cob.id,
        amount: 100.0,
        paymentType: 'PIX',
        status: 'PAID',
        creditParty: { name: 'Pagador Teste', email: 'p@test.com', taxId: '123' },
      },
    };
    const res = await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });
    expect(res.status).toBe(200);

    expect(await getSaldo(testDb, user.id)).toBe(9750);
    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('paid');
  });

  it('is idempotent for the same transactionId', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: 'http://x/webhook' });

    const body = {
      requestBody: { transactionType: 'RECEIVEPIX', transactionId: 'tx-bspay-2', external_id: cob.id, amount: 100.0, paymentType: 'PIX', status: 'PAID' },
    };
    await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });
    await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });

    expect(await getSaldo(testDb, user.id)).toBe(9750);
  });
});
```

- [ ] **Step 2: Rodar o teste para confirmar falha**

Run: `corepack pnpm test "app/api/webhooks/bspay/[token]/route.test.ts"`
Expected: FAIL — `Cannot find module './route'`.

- [ ] **Step 3: Implementar `app/api/webhooks/bspay/[token]/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { processCobrancaWebhook } from '@/src/services/cobranca';

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!process.env.BSPAY_WEBHOOK_TOKEN || token !== process.env.BSPAY_WEBHOOK_TOKEN) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const payload = await req.json().catch(() => null);
  const body = payload?.requestBody;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'json inválido' }, { status: 400 });

  if (body.transactionType === 'RECEIVEPIX') {
    await processCobrancaWebhook(db, {
      providerEventId: String(body.transactionId),
      externalId: String(body.external_id),
      status: String(body.status),
      contraparte: body.creditParty?.name,
    });
  }

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Rodar o teste para confirmar sucesso**

Run: `corepack pnpm test "app/api/webhooks/bspay/[token]/route.test.ts"`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add "app/api/webhooks/bspay/[token]/route.ts" "app/api/webhooks/bspay/[token]/route.test.ts"
git commit -m "feat(api): bspay payment webhook receiver (token-protected, idempotent)"
```

---

## Task 8: Dependência `qrcode` para renderização client-side

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`

- [ ] **Step 1: Instalar `qrcode` e seus types**

Run: `corepack pnpm add qrcode && corepack pnpm add -D @types/qrcode`
Expected: `package.json` `dependencies` ganha `"qrcode": "^1.5.x"` e `devDependencies` ganha `"@types/qrcode": "^1.5.x"`.

- [ ] **Step 2: Verificar instalação**

Run: `corepack pnpm exec node -e "require('qrcode'); console.log('ok')"`
Expected: imprime `ok`.

- [ ] **Step 3: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore: add qrcode dependency for client-side QR rendering"
```

---

## Task 9: UI — formulário de criação (`/app/receber`)

**Files:**
- Create: `app/app/receber/page.tsx`

Contexto: componentes `Button`, `Input`, `Label` em `@/components/ui/*` (já usados em `app/(auth)/cadastro/page.tsx`). `parseBRLToCents` em `@/src/domain/money` converte "100,00" → `10000`. Layout `app/app/layout.tsx` já garante usuário autenticado e KYC aprovado — esta página não precisa repetir essas checagens.

- [ ] **Step 1: Implementar `app/app/receber/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseBRLToCents } from '@/src/domain/money';

export default function ReceberPage() {
  const router = useRouter();
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const valorCents = parseBRLToCents(valor);
    if (valorCents <= 0) { setError('Informe um valor válido.'); return; }

    setPending(true);
    const res = await fetch('/api/cobrancas', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valorCents, descricao: descricao || undefined }),
    });
    setPending(false);
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro ao criar cobrança'); return; }
    const j = await res.json();
    router.push(`/app/receber/${j.id}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Receber via PIX</h1>
      <form onSubmit={onSubmit} className="w-full space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <div className="space-y-1.5">
          <Label htmlFor="valor">Valor (R$)</Label>
          <Input id="valor" inputMode="decimal" placeholder="0,00" required
                 value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="descricao">Descrição (opcional)</Label>
          <Input id="descricao" maxLength={140}
                 value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Gerando…' : 'Gerar cobrança PIX'}
        </Button>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: Verificar tipos**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 3: Commit**

```bash
git add app/app/receber/page.tsx
git commit -m "feat(ui): cobrança PIX creation form at /app/receber"
```

---

## Task 10: UI — exibição de QR e status (`/app/receber/[id]`)

**Files:**
- Create: `app/app/receber/[id]/page.tsx`
- Create: `app/app/receber/[id]/cobranca-status.tsx`

Contexto: `getCobranca(db, {id, userId})` retorna `null` se não existe/não pertence ao usuário → `notFound()` (Next.js). `formatBRL(cents)` em `@/src/domain/money` formata centavos como "R$ 100,00". Lib `qrcode` (Task 8) gera data-URL via `QRCode.toDataURL(text)`.

- [ ] **Step 1: Implementar o componente cliente `app/app/receber/[id]/cobranca-status.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatBRL } from '@/src/domain/money';

export interface CobrancaInitial {
  id: string;
  status: 'pending' | 'paid' | 'expired';
  valorBaseCents: number;
  liquidoCents: number;
  qrCode: string | null;
  expiresAt: string;
  paidAt: string | null;
}

export function CobrancaStatus({ initial }: { initial: CobrancaInitial }) {
  const [cob, setCob] = useState(initial);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!cob.qrCode) { setQrDataUrl(null); return; }
    QRCode.toDataURL(cob.qrCode, { width: 240 }).then(setQrDataUrl);
  }, [cob.qrCode]);

  useEffect(() => {
    if (cob.status === 'paid') return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/cobrancas/${cob.id}`);
      if (!res.ok) return;
      const j = await res.json();
      setCob(j);
    }, 3000);
    return () => clearInterval(interval);
  }, [cob.id, cob.status]);

  async function copy() {
    if (!cob.qrCode) return;
    await navigator.clipboard.writeText(cob.qrCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function retry() {
    setRetrying(true);
    const res = await fetch(`/api/cobrancas/${cob.id}/retry`, { method: 'POST' });
    setRetrying(false);
    if (res.ok) setCob(await res.json());
  }

  if (cob.status === 'paid') {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <CheckCircle2 className="size-12 text-success" />
        <h2 className="text-xl font-bold">Pagamento recebido!</h2>
        <p className="text-muted-foreground">
          {formatBRL(cob.liquidoCents)} creditado na sua conta.
        </p>
      </div>
    );
  }

  const expired = new Date(cob.expiresAt).getTime() < Date.now();

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className="text-3xl font-bold">{formatBRL(cob.valorBaseCents)}</p>

      {cob.qrCode ? (
        <>
          {qrDataUrl && <img src={qrDataUrl} alt="QR code PIX" width={240} height={240} />}
          <Button onClick={copy} variant="outline" className="gap-2">
            <Copy className="size-4" /> {copied ? 'Copiado!' : 'Copiar código'}
          </Button>
        </>
      ) : (
        <Button onClick={retry} disabled={retrying} className="gap-2">
          <RefreshCw className="size-4" /> {retrying ? 'Gerando…' : 'Tentar novamente'}
        </Button>
      )}

      {expired ? (
        <p className="text-sm text-warning">Cobrança expirada. Pagamentos recebidos ainda serão creditados.</p>
      ) : (
        <p className="text-sm text-muted-foreground">Aguardando pagamento…</p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Implementar a página servidora `app/app/receber/[id]/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { getCobranca } from '@/src/services/cobranca';
import { CobrancaStatus } from './cobranca-status';

export default async function ReceberCobrancaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let userId: string;
  try { userId = await requireUserId(); }
  catch { notFound(); }

  const cob = await getCobranca(db, { id, userId });
  if (!cob) notFound();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6">
      <CobrancaStatus initial={{
        id: cob.id,
        status: cob.status,
        valorBaseCents: cob.valorBaseCents,
        liquidoCents: cob.liquidoCents,
        qrCode: cob.qrCode,
        expiresAt: cob.expiresAt.toISOString(),
        paidAt: cob.paidAt ? cob.paidAt.toISOString() : null,
      }} />
    </main>
  );
}
```

- [ ] **Step 3: Verificar tipos**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 4: Commit**

```bash
git add app/app/receber/[id]/page.tsx app/app/receber/[id]/cobranca-status.tsx
git commit -m "feat(ui): QR code display + polling status at /app/receber/[id]"
```

---

## Task 11: Link de navegação no dashboard (`/app`)

**Files:**
- Modify: `app/app/page.tsx`

- [ ] **Step 1: Atualizar `app/app/page.tsx`**

Replace the whole file:

```tsx
import Link from 'next/link';
import { ArrowDownLeft } from 'lucide-react';

export default function AppHome() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">Início</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          href="/app/receber"
          className="flex items-center gap-3 rounded-lg border bg-card p-4 shadow-sm transition hover:bg-accent"
        >
          <ArrowDownLeft className="size-8 text-success" />
          <div>
            <p className="font-semibold">Receber</p>
            <p className="text-sm text-muted-foreground">Gerar cobrança PIX (QR code)</p>
          </div>
        </Link>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Verificar tipos**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 3: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat(ui): link to cobrança PIX flow from dashboard home"
```

---

## Task 12: Suíte completa + cobertura

**Files:** nenhum (apenas verificação)

- [ ] **Step 1: Rodar a suíte completa**

Run: `corepack pnpm test`
Expected: todos os testes passam (suíte anterior + os novos desta plano).

- [ ] **Step 2: Rodar cobertura nos arquivos novos/alterados**

Run: `corepack pnpm test:cov`
Expected: `src/services/cobranca.ts`, `src/lib/bspay/real.ts`, `src/lib/bspay/instance.ts`, `app/api/cobrancas/**`, `app/api/webhooks/bspay/**` com cobertura de linhas ≥ 90% (ou 100% nos arquivos pequenos).

- [ ] **Step 3: Type-check completo**

Run: `corepack pnpm exec tsc --noEmit`
Expected: 0 erros.

- [ ] **Step 4: Commit final (se houver ajustes de cobertura)**

```bash
git add -A
git commit -m "test: coverage adjustments for Plano 3 (cobrança PIX)"
```
(Só commitar se houver mudanças — se a cobertura já estiver ok desde a Task 11, pular este commit.)

---

## Pós-implementação (manual, fora deste plano)

Quando a conta bspay for aprovada e as credenciais (`client_id`/`client_secret`) chegarem:
1. Adicionar `BSPAY_CLIENT_ID` e `BSPAY_CLIENT_SECRET` reais em `.env.local` (e produção).
2. Gerar um `BSPAY_WEBHOOK_TOKEN` aleatório forte para produção (o de dev pode continuar como está).
3. Reiniciar o servidor — `src/lib/bspay/instance.ts` passa a usar `createRealBspay` automaticamente (sem mudança de código).
4. Testar fim a fim com ngrok, como feito no Plano 2 com a Didit: configurar `postbackUrl` apontando para o túnel e gerar uma cobrança real.
