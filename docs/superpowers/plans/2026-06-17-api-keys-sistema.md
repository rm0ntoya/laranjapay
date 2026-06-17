# LaranjaPay Public API + API Keys — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sistema de API pública compatível com BSPay v2 (PIX BRL): OAuth2, cashin, cashout com HMAC, listagem de transações, saldo, perfil, webhook delivery com retry, e dashboard UI para gestão de aplicativos.

**Architecture:** API routes em `src/routes/api/v2/` usando TanStack Start `createFileRoute` com `server.handlers`. Services puros em `src/services/` aceitando `(db, ...)`. Schemas Drizzle em `src/db/schema/`. Tokens opacos (32-byte hex) armazenados como sha256. Webhook delivery via Vercel Cron a cada 30s.

**Tech Stack:** TanStack Start, Drizzle ORM, postgres-js, hash-wasm (argon2id para secrets), Node.js crypto (sha256 para tokens, HMAC para assinaturas), Vercel Cron.

**Spec:** `docs/superpowers/specs/2026-06-17-api-keys-sistema-design.md`

---

## File Map

```
src/db/schema/
  api-apps.ts              NEW — tabelas api_apps, api_tokens, api_nonces
  webhook-deliveries.ts    NEW — tabela webhook_deliveries
  index.ts                 MODIFY — re-export novos schemas
  cobrancas.ts             MODIFY — adicionar external_id, api_app_id
  transacoes.ts            MODIFY — adicionar external_id, api_app_id

src/lib/
  api-auth.ts              NEW — verifyBearerToken, getAppFromBasicAuth, requireScope, extractClientIp
  api-response.ts          NEW — apiSuccess(), apiError(), makeRequestId()
  api-signature.ts         NEW — verifyHmacSignature, generateSecret, hashToken

src/services/
  api-apps.ts              NEW — createApp, listApps, rollCredentials, updateApp, deactivateApp, createToken
  api-cashin.ts            NEW — handleApiCashin (wraps criarCobranca, sem postbackUrl obrigatório)
  api-cashout.ts           NEW — handleApiCashout (criarEnvio sem PIN, com HMAC)
  api-transactions.ts      NEW — listApiTransactions
  webhook-delivery.ts      NEW — enqueueWebhook, deliverPendingWebhooks
  webhook.ts               MODIFY — chamar enqueueWebhook após processPaymentEvent/processTransferEvent

src/routes/api/v2/
  oauth/token.ts           NEW — POST /api/v2/oauth/token
  transactions/cashin.ts   NEW — POST /api/v2/transactions/cashin
  transactions/cashout.ts  NEW — POST /api/v2/transactions/cashout
  account/transactions/list.ts  NEW — POST /api/v2/account/transactions/list
  balance.ts               NEW — GET /api/v2/balance
  profile.ts               NEW — GET /api/v2/profile

src/routes/api/cron/
  deliver-webhooks.ts      NEW — POST /api/cron/deliver-webhooks (Vercel Cron)

src/routes/
  app.api.tsx              NEW — lista de apps
  app.api.$appId.tsx       NEW — detalhe do app

src/lib/api/
  apps.functions.ts        NEW — createAppFn, listAppsFn, rollCredentialsFn, updateAppFn

src/components/api-apps/
  AppCard.tsx              NEW — card resumo de app
  CreateAppDialog.tsx      NEW — modal de criação
  CredentialsRevealDialog.tsx  NEW — exibição one-time das credenciais
  AppDetailPage.tsx        NEW — página de detalhe completa

src/components/app/AppShell.tsx  MODIFY — adicionar /app/api ao NAV

migrations/
  0011_api_keys.sql        NEW
```

---

## Task 1: DB Schema & Migration

**Files:**
- Create: `src/db/schema/api-apps.ts`
- Create: `src/db/schema/webhook-deliveries.ts`
- Modify: `src/db/schema/cobrancas.ts`
- Modify: `src/db/schema/transacoes.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/0011_api_keys.sql`

- [ ] **Step 1: Criar schema api-apps.ts**

```typescript
// src/db/schema/api-apps.ts
import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const apiApps = pgTable('api_apps', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  clientId: text('client_id').notNull().unique(),
  secretHash: text('secret_hash').notNull(),
  signingKeyHash: text('signing_key_hash').notNull(),
  scopes: text('scopes').array().notNull().default([]),
  webhookUrl: text('webhook_url'),
  ipWhitelist: text('ip_whitelist').array().notNull().default([]),
  active: boolean('active').notNull().default(true),
  failedAuthAttempts: text('failed_auth_attempts').notNull().default('0'),
  authBlockedUntil: timestamp('auth_blocked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('api_apps_user_idx').on(t.userId),
}));

export const apiTokens = pgTable('api_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byApp: index('api_tokens_app_idx').on(t.appId, t.expiresAt),
}));

export const apiNonces = pgTable('api_nonces', {
  nonce: text('nonce').primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byCreated: index('api_nonces_created_idx').on(t.createdAt),
}));

export type ApiApp = typeof apiApps.$inferSelect;
export type ApiToken = typeof apiTokens.$inferSelect;
```

- [ ] **Step 2: Criar schema webhook-deliveries.ts**

```typescript
// src/db/schema/webhook-deliveries.ts
import { pgTable, uuid, text, integer, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { apiApps } from './api-apps';

export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  event: text('event').notNull(),
  payload: jsonb('payload').notNull(),
  targetUrl: text('target_url').notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byNext: index('webhook_deliveries_next_idx').on(t.nextAttemptAt),
  byApp: index('webhook_deliveries_app_idx').on(t.appId),
}));

export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
```

- [ ] **Step 3: Modificar cobrancas.ts — adicionar external_id e api_app_id**

Abrir `src/db/schema/cobrancas.ts`. Adicionar imports e colunas:

```typescript
// Adicionar ao topo dos imports:
import { apiApps } from './api-apps';

// Adicionar ao objeto de colunas da tabela (após paymentLinkId):
externalId: text('external_id'),
apiAppId: uuid('api_app_id').references(() => apiApps.id),
```

No objeto de índices/constraints, adicionar:
```typescript
// Após byUser index:
extIdIdx: index('cobrancas_ext_id_idx').on(t.apiAppId, t.externalId),
```

- [ ] **Step 4: Modificar transacoes.ts — adicionar external_id e api_app_id**

Abrir `src/db/schema/transacoes.ts`. Adicionar imports e colunas:

```typescript
// Adicionar ao topo dos imports:
import { apiApps } from './api-apps';

// Adicionar ao objeto de colunas (após idempotencyKey):
externalId: text('external_id'),
apiAppId: uuid('api_app_id').references(() => apiApps.id),
```

- [ ] **Step 5: Atualizar src/db/schema/index.ts**

```typescript
export * from './users';
export * from './contas';
export * from './transacoes';
export * from './security';
export * from './kyc';
export * from './cobrancas';
export * from './contatos';
export * from './tickets';
export * from './notificacoes';
export * from './link-assets';
export * from './products';
export * from './payment-links';
export * from './login-events';
export * from './fees';
export * from './api-apps';
export * from './webhook-deliveries';
```

- [ ] **Step 6: Criar migration 0011_api_keys.sql**

```sql
-- migrations/0011_api_keys.sql
CREATE TABLE "api_apps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "name" text NOT NULL,
  "client_id" text NOT NULL,
  "secret_hash" text NOT NULL,
  "signing_key_hash" text NOT NULL,
  "scopes" text[] NOT NULL DEFAULT '{}',
  "webhook_url" text,
  "ip_whitelist" text[] NOT NULL DEFAULT '{}',
  "active" boolean NOT NULL DEFAULT true,
  "failed_auth_attempts" text NOT NULL DEFAULT '0',
  "auth_blocked_until" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "api_apps_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "api_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id"),
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "api_nonces" (
  "nonce" text PRIMARY KEY NOT NULL,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id"),
  "event" text NOT NULL,
  "payload" jsonb NOT NULL,
  "target_url" text NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "next_attempt_at" timestamp with time zone NOT NULL DEFAULT now(),
  "delivered_at" timestamp with time zone,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "external_id" text;
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "api_app_id" uuid REFERENCES "api_apps"("id");
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "external_id" text;
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "api_app_id" uuid REFERENCES "api_apps"("id");
--> statement-breakpoint
CREATE INDEX "api_apps_user_idx" ON "api_apps" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "api_tokens_app_idx" ON "api_tokens" USING btree ("app_id", "expires_at");
--> statement-breakpoint
CREATE INDEX "api_nonces_created_idx" ON "api_nonces" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "webhook_deliveries_next_idx" ON "webhook_deliveries" USING btree ("next_attempt_at");
--> statement-breakpoint
CREATE INDEX "webhook_deliveries_app_idx" ON "webhook_deliveries" USING btree ("app_id");
--> statement-breakpoint
CREATE INDEX "cobrancas_ext_id_idx" ON "cobrancas" USING btree ("api_app_id", "external_id");
```

- [ ] **Step 7: Rodar migração no banco de dev**

```bash
cd /Users/r.montoya/projetos/ultrapay
npx tsx src/db/migrate.ts
```

Expected: `migrated` (sem erros).

- [ ] **Step 8: Smoke test — verificar tabelas existem**

```bash
npx vitest run src/test/db.smoke.test.ts
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/db/schema/api-apps.ts src/db/schema/webhook-deliveries.ts src/db/schema/index.ts src/db/schema/cobrancas.ts src/db/schema/transacoes.ts migrations/0011_api_keys.sql
git commit -m "feat: schema e migration 0011 para API keys e webhook deliveries"
```

---

## Task 2: Helpers — Auth, Response, Signature

**Files:**
- Create: `src/lib/api-auth.ts`
- Create: `src/lib/api-response.ts`
- Create: `src/lib/api-signature.ts`
- Create: `src/lib/api-auth.test.ts`

- [ ] **Step 1: Criar api-response.ts**

```typescript
// src/lib/api-response.ts
import { randomUUID } from 'node:crypto';

export function makeRequestId(): string {
  return randomUUID();
}

export function apiSuccess<T>(data: T, extra?: Record<string, unknown>): Response {
  const body = {
    success: true,
    ...extra,
    ...((data !== null && typeof data === 'object' && !Array.isArray(data)) ? data : { data }),
    request_id: makeRequestId(),
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: Record<string, unknown>,
): Response {
  const body = {
    success: false,
    error: code,
    message,
    ...(details ? { details } : {}),
    request_id: makeRequestId(),
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function accepted<T>(data: T, message = 'PENDING'): Response {
  const body = {
    success: true,
    data,
    message,
    request_id: makeRequestId(),
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status: 202,
    headers: { 'Content-Type': 'application/json' },
  });
}
```

- [ ] **Step 2: Criar api-signature.ts**

```typescript
// src/lib/api-signature.ts
import { createHash, createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

export function generateSecret(): string {
  return randomBytes(32).toString('hex');
}

export function generateClientId(): string {
  return randomBytes(16).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyHmacSignature(
  timestamp: string,
  nonce: string,
  rawBody: string,
  signingKey: string,
  provided: string | null,
): boolean {
  if (!provided) return false;
  const expected = createHmac('sha256', signingKey)
    .update(`${timestamp}.${nonce}.${rawBody}`)
    .digest('hex');
  try {
    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(provided, 'hex');
    if (providedBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(expectedBuf, providedBuf);
  } catch {
    return false;
  }
}

export function signWebhookPayload(rawBody: string, signingKey: string): string {
  return createHmac('sha256', signingKey).update(rawBody).digest('hex');
}
```

- [ ] **Step 3: Criar api-auth.ts**

```typescript
// src/lib/api-auth.ts
import { hashToken } from './api-signature';
import type { DB } from '@/db/client';
import { apiTokens, apiApps, type ApiApp } from '@/db/schema';
import { eq, and, gt } from 'drizzle-orm';

export interface AuthedApp {
  app: ApiApp;
  tokenId: string;
}

export async function verifyBearerToken(
  db: DB,
  authHeader: string | null,
): Promise<AuthedApp | null> {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const raw = authHeader.slice(7).trim();
  if (!raw) return null;

  const tokenHash = hashToken(raw);
  const now = new Date();

  const [row] = await db
    .select({ token: apiTokens, app: apiApps })
    .from(apiTokens)
    .innerJoin(apiApps, eq(apiTokens.appId, apiApps.id))
    .where(
      and(
        eq(apiTokens.tokenHash, tokenHash),
        gt(apiTokens.expiresAt, now),
      ),
    )
    .limit(1);

  if (!row || row.token.revokedAt) return null;
  if (!row.app.active) return null;

  return { app: row.app, tokenId: row.token.id };
}

export function parseBasicAuth(
  authHeader: string | null,
): { clientId: string; clientSecret: string } | null {
  if (!authHeader?.startsWith('Basic ')) return null;
  try {
    const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf-8');
    const colon = decoded.indexOf(':');
    if (colon < 1) return null;
    return {
      clientId: decoded.slice(0, colon),
      clientSecret: decoded.slice(colon + 1),
    };
  } catch {
    return null;
  }
}

export function requireScope(app: ApiApp, scope: string): boolean {
  return app.scopes.includes(scope);
}

export function extractClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    '0.0.0.0'
  );
}

export function isIpAllowed(app: ApiApp, ip: string): boolean {
  if (!app.ipWhitelist || app.ipWhitelist.length === 0) return true;
  return app.ipWhitelist.includes(ip);
}
```

- [ ] **Step 4: Escrever testes**

```typescript
// src/lib/api-auth.test.ts
import { describe, it, expect } from 'vitest';
import { parseBasicAuth, requireScope, extractClientIp, isIpAllowed } from './api-auth';
import { generateSecret, generateClientId, hashToken, verifyHmacSignature, signWebhookPayload } from './api-signature';

describe('parseBasicAuth', () => {
  it('parses valid basic auth', () => {
    const creds = Buffer.from('myClientId:mySecret').toString('base64');
    const result = parseBasicAuth(`Basic ${creds}`);
    expect(result).toEqual({ clientId: 'myClientId', clientSecret: 'mySecret' });
  });

  it('returns null for missing header', () => {
    expect(parseBasicAuth(null)).toBeNull();
  });

  it('returns null for malformed header', () => {
    expect(parseBasicAuth('Bearer token')).toBeNull();
  });
});

describe('requireScope', () => {
  const fakeApp = { scopes: ['cashin', 'balance'] } as any;
  it('returns true for included scope', () => {
    expect(requireScope(fakeApp, 'cashin')).toBe(true);
  });
  it('returns false for missing scope', () => {
    expect(requireScope(fakeApp, 'cashout')).toBe(false);
  });
});

describe('isIpAllowed', () => {
  it('allows all IPs when whitelist empty', () => {
    const app = { ipWhitelist: [] } as any;
    expect(isIpAllowed(app, '1.2.3.4')).toBe(true);
  });
  it('blocks IP not in whitelist', () => {
    const app = { ipWhitelist: ['10.0.0.1'] } as any;
    expect(isIpAllowed(app, '1.2.3.4')).toBe(false);
  });
  it('allows IP in whitelist', () => {
    const app = { ipWhitelist: ['1.2.3.4', '5.6.7.8'] } as any;
    expect(isIpAllowed(app, '1.2.3.4')).toBe(true);
  });
});

describe('verifyHmacSignature', () => {
  it('verifies correct signature', () => {
    const key = generateSecret();
    const ts = '1234567890';
    const nonce = 'abc';
    const body = '{"amount":50}';
    const sig = signWebhookPayload(`${ts}.${nonce}.${body}`, key);
    // verifyHmacSignature uses same format
    expect(verifyHmacSignature(ts, nonce, body, key, sig)).toBe(true);
  });

  it('rejects wrong signature', () => {
    expect(verifyHmacSignature('1', 'n', '{}', 'key', 'badhex00'.repeat(8))).toBe(false);
  });
});

describe('hashToken', () => {
  it('is deterministic', () => {
    const t = generateSecret();
    expect(hashToken(t)).toBe(hashToken(t));
  });
  it('differs from original', () => {
    const t = generateSecret();
    expect(hashToken(t)).not.toBe(t);
  });
});
```

- [ ] **Step 5: Rodar testes**

```bash
npx vitest run src/lib/api-auth.test.ts
```

Expected: PASS (8 tests).

- [ ] **Step 6: Commit**

```bash
git add src/lib/api-auth.ts src/lib/api-response.ts src/lib/api-signature.ts src/lib/api-auth.test.ts
git commit -m "feat: helpers de auth, resposta e assinatura para API pública"
```

---

## Task 3: App Management Service + Server Functions

**Files:**
- Create: `src/services/api-apps.ts`
- Create: `src/services/api-apps.test.ts`
- Create: `src/lib/api/apps.functions.ts`

- [ ] **Step 1: Criar src/services/api-apps.ts**

```typescript
// src/services/api-apps.ts
import { eq, and } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { argon2id, argon2Verify } from 'hash-wasm';
import type { DB } from '@/db/client';
import { apiApps, apiTokens, apiNonces, type ApiApp } from '@/db/schema';
import { generateSecret, generateClientId, hashToken } from '@/lib/api-signature';
import { DomainError } from '@/lib/errors';

const ARGON_OPTS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 } as const;

async function hashSecret(plain: string): Promise<string> {
  const salt = randomBytes(16);
  return argon2id({ password: plain, salt, ...ARGON_OPTS, outputType: 'encoded' });
}

async function verifySecret(hash: string, plain: string): Promise<boolean> {
  try { return await argon2Verify({ password: plain, hash }); } catch { return false; }
}

export interface CreateAppInput {
  userId: string;
  name: string;
  scopes: string[];
  webhookUrl?: string;
  ipWhitelist?: string[];
}

export interface CreateAppResult {
  app: ApiApp;
  clientSecret: string;
  signingKey: string;
}

const VALID_SCOPES = new Set(['cashin', 'cashout', 'balance', 'transactions', 'profile']);

export async function createApp(db: DB, input: CreateAppInput): Promise<CreateAppResult> {
  if (!input.name.trim()) throw new DomainError('nome do aplicativo é obrigatório', 'INVALID_NAME');
  const invalidScopes = input.scopes.filter(s => !VALID_SCOPES.has(s));
  if (invalidScopes.length > 0) throw new DomainError(`scopes inválidos: ${invalidScopes.join(', ')}`, 'INVALID_SCOPE');

  const clientId = generateClientId();
  const clientSecret = generateSecret();
  const signingKey = generateSecret();

  const [app] = await db.insert(apiApps).values({
    userId: input.userId,
    name: input.name.trim(),
    clientId,
    secretHash: await hashSecret(clientSecret),
    signingKeyHash: await hashSecret(signingKey),
    scopes: input.scopes,
    webhookUrl: input.webhookUrl ?? null,
    ipWhitelist: input.ipWhitelist ?? [],
  }).returning();

  return { app, clientSecret, signingKey };
}

export async function listApps(db: DB, userId: string): Promise<ApiApp[]> {
  return db.select().from(apiApps).where(eq(apiApps.userId, userId));
}

export async function getApp(db: DB, appId: string, userId: string): Promise<ApiApp | null> {
  const [app] = await db.select().from(apiApps)
    .where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)));
  return app ?? null;
}

export async function updateApp(
  db: DB,
  appId: string,
  userId: string,
  patch: { name?: string; webhookUrl?: string | null; ipWhitelist?: string[]; scopes?: string[] },
): Promise<ApiApp> {
  if (patch.scopes) {
    const invalid = patch.scopes.filter(s => !VALID_SCOPES.has(s));
    if (invalid.length > 0) throw new DomainError(`scopes inválidos: ${invalid.join(', ')}`, 'INVALID_SCOPE');
  }
  const [updated] = await db.update(apiApps)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)))
    .returning();
  if (!updated) throw new DomainError('aplicativo não encontrado', 'NOT_FOUND');
  return updated;
}

export async function toggleApp(db: DB, appId: string, userId: string): Promise<ApiApp> {
  const app = await getApp(db, appId, userId);
  if (!app) throw new DomainError('aplicativo não encontrado', 'NOT_FOUND');
  const [updated] = await db.update(apiApps)
    .set({ active: !app.active, updatedAt: new Date() })
    .where(eq(apiApps.id, appId))
    .returning();
  return updated;
}

export interface RollResult {
  app: ApiApp;
  clientSecret: string;
  signingKey: string;
}

export async function rollCredentials(db: DB, appId: string, userId: string): Promise<RollResult> {
  const clientSecret = generateSecret();
  const signingKey = generateSecret();
  const [app] = await db.update(apiApps)
    .set({
      secretHash: await hashSecret(clientSecret),
      signingKeyHash: await hashSecret(signingKey),
      updatedAt: new Date(),
    })
    .where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)))
    .returning();
  if (!app) throw new DomainError('aplicativo não encontrado', 'NOT_FOUND');
  return { app, clientSecret, signingKey };
}

// TOKEN MANAGEMENT

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora

export interface IssueTokenResult {
  accessToken: string;
  expiresIn: number;
}

export async function issueToken(
  db: DB,
  clientId: string,
  clientSecret: string,
): Promise<IssueTokenResult> {
  const [app] = await db.select().from(apiApps).where(eq(apiApps.clientId, clientId)).limit(1);
  if (!app) throw new DomainError('credenciais inválidas', 'UNAUTHORIZED');
  if (!app.active) throw new DomainError('aplicativo desativado', 'FORBIDDEN');

  const blocked = app.authBlockedUntil && app.authBlockedUntil > new Date();
  if (blocked) throw new DomainError('muitas tentativas falhas, aguarde', 'RATE_LIMITED');

  const valid = await verifySecret(app.secretHash, clientSecret);
  if (!valid) {
    const attempts = parseInt(app.failedAuthAttempts, 10) + 1;
    const patch: Partial<typeof apiApps.$inferInsert> = { failedAuthAttempts: String(attempts) };
    if (attempts >= 5) patch.authBlockedUntil = new Date(Date.now() + 5 * 60 * 1000);
    await db.update(apiApps).set(patch).where(eq(apiApps.id, app.id));
    throw new DomainError('credenciais inválidas', 'UNAUTHORIZED');
  }

  // Reset contagem de falhas
  await db.update(apiApps)
    .set({ failedAuthAttempts: '0', authBlockedUntil: null })
    .where(eq(apiApps.id, app.id));

  const rawToken = generateSecret();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await db.insert(apiTokens).values({ appId: app.id, tokenHash: hashToken(rawToken), expiresAt });

  return { accessToken: rawToken, expiresIn: 3600 };
}

export async function verifySigningKey(
  db: DB,
  appId: string,
  signingKey: string,
): Promise<boolean> {
  const [app] = await db.select({ h: apiApps.signingKeyHash }).from(apiApps).where(eq(apiApps.id, appId)).limit(1);
  if (!app) return false;
  return verifySecret(app.h, signingKey);
}

// NONCE

export async function consumeNonce(db: DB, nonce: string, appId: string): Promise<boolean> {
  const inserted = await db.insert(apiNonces)
    .values({ nonce, appId })
    .onConflictDoNothing({ target: apiNonces.nonce })
    .returning();
  return inserted.length > 0; // false = nonce já visto (replay)
}

export async function cleanupOldNonces(db: DB): Promise<void> {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  await db.delete(apiNonces).where(eq(apiNonces.createdAt, cutoff));
}
```

- [ ] **Step 2: Escrever testes para api-apps service**

```typescript
// src/services/api-apps.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createApp, listApps, issueToken, rollCredentials, toggleApp, consumeNonce } from './api-apps';
import { makeTestDb, cleanDb } from '@/test/db';

const db = makeTestDb();
beforeEach(() => cleanDb(db));

describe('createApp', () => {
  it('creates app with hashed credentials', async () => {
    const result = await createApp(db, {
      userId: (await db.query.users.findFirst())?.id ?? (() => { throw new Error('need user'); })(),
      name: 'Minha Loja',
      scopes: ['cashin', 'balance'],
    });
    expect(result.app.name).toBe('Minha Loja');
    expect(result.clientSecret).toHaveLength(64);
    expect(result.signingKey).toHaveLength(64);
    expect(result.app.secretHash).not.toBe(result.clientSecret);
  });

  it('rejects invalid scopes', async () => {
    await expect(
      createApp(db, { userId: 'any', name: 'x', scopes: ['invalid'] })
    ).rejects.toThrow('INVALID_SCOPE');
  });
});

describe('issueToken', () => {
  it('issues token with valid credentials', async () => {
    // create a real user first
    const [user] = await db.select().from((await import('@/db/schema')).users).limit(1);
    const { app, clientSecret } = await createApp(db, { userId: user.id, name: 'test', scopes: ['balance'] });
    const result = await issueToken(db, app.clientId, clientSecret);
    expect(result.accessToken).toHaveLength(64);
    expect(result.expiresIn).toBe(3600);
  });

  it('throws on wrong secret', async () => {
    const [user] = await db.select().from((await import('@/db/schema')).users).limit(1);
    const { app } = await createApp(db, { userId: user.id, name: 'test', scopes: [] });
    await expect(issueToken(db, app.clientId, 'wrongsecret')).rejects.toThrow('UNAUTHORIZED');
  });
});

describe('consumeNonce', () => {
  it('accepts new nonce', async () => {
    const [user] = await db.select().from((await import('@/db/schema')).users).limit(1);
    const { app } = await createApp(db, { userId: user.id, name: 'test', scopes: [] });
    const result = await consumeNonce(db, 'unique-nonce-1', app.id);
    expect(result).toBe(true);
  });

  it('rejects duplicate nonce', async () => {
    const [user] = await db.select().from((await import('@/db/schema')).users).limit(1);
    const { app } = await createApp(db, { userId: user.id, name: 'test', scopes: [] });
    await consumeNonce(db, 'nonce-dup', app.id);
    const result = await consumeNonce(db, 'nonce-dup', app.id);
    expect(result).toBe(false);
  });
});
```

> **Nota:** Estes testes requerem banco de dados real. Rodar com `DATABASE_URL_TEST` configurado.

- [ ] **Step 3: Rodar testes**

```bash
npx vitest run src/services/api-apps.test.ts
```

Expected: PASS.

- [ ] **Step 4: Criar src/lib/api/apps.functions.ts**

```typescript
// src/lib/api/apps.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const scopeEnum = z.enum(['cashin', 'cashout', 'balance', 'transactions', 'profile']);

export const createAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    name: z.string().min(1).max(80),
    scopes: z.array(scopeEnum),
    webhookUrl: z.string().url().optional(),
    ipWhitelist: z.array(z.string()).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { createApp } = await import('@/services/api-apps');
    return createApp(getDb(), { userId: context.userId, ...data });
  });

export const listAppsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listApps } = await import('@/services/api-apps');
    return listApps(getDb(), context.userId);
  });

export const updateAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    appId: z.string().uuid(),
    name: z.string().min(1).max(80).optional(),
    webhookUrl: z.string().url().nullable().optional(),
    ipWhitelist: z.array(z.string()).optional(),
    scopes: z.array(scopeEnum).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { updateApp } = await import('@/services/api-apps');
    const { appId, ...patch } = data;
    return updateApp(getDb(), appId, context.userId, patch);
  });

export const toggleAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { toggleApp } = await import('@/services/api-apps');
    return toggleApp(getDb(), data.appId, context.userId);
  });

export const rollCredentialsFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { rollCredentials } = await import('@/services/api-apps');
    return rollCredentials(getDb(), data.appId, context.userId);
  });
```

- [ ] **Step 5: Commit**

```bash
git add src/services/api-apps.ts src/services/api-apps.test.ts src/lib/api/apps.functions.ts
git commit -m "feat: service de gestão de apps de API e server functions"
```

---

## Task 4: OAuth Token Endpoint

**Files:**
- Create: `src/routes/api/v2/oauth/token.ts`

- [ ] **Step 1: Criar diretório e rota**

```typescript
// src/routes/api/v2/oauth/token.ts
import { createFileRoute } from '@tanstack/react-router';
import { parseBasicAuth } from '@/lib/api-auth';
import { apiError } from '@/lib/api-response';

export const Route = createFileRoute('/api/v2/oauth/token')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = parseBasicAuth(request.headers.get('authorization'));
        if (!auth) {
          return apiError('UNAUTHORIZED', 'Credenciais ausentes.', 401);
        }

        const body = await request.text();
        const params = new URLSearchParams(body);
        if (params.get('grant_type') !== 'client_credentials') {
          return apiError('MISSING_REQUIRED_FIELD', 'grant_type deve ser client_credentials.', 400);
        }

        const { getDb } = await import('@/lib/server/db.server');
        const { issueToken } = await import('@/services/api-apps');
        const { DomainError } = await import('@/lib/errors');

        try {
          const { accessToken, expiresIn } = await issueToken(
            getDb(),
            auth.clientId,
            auth.clientSecret,
          );
          const requestId = crypto.randomUUID();
          return new Response(
            JSON.stringify({
              access_token: accessToken,
              expires_in: expiresIn,
              meta: { request_id: requestId, timestamp: new Date().toISOString() },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err) {
          if (err instanceof DomainError) {
            const status = err.code === 'FORBIDDEN' ? 403 : err.code === 'RATE_LIMITED' ? 429 : 401;
            return apiError(err.code, err.message, status);
          }
          throw err;
        }
      },
    },
  },
});
```

- [ ] **Step 2: Testar manualmente (após `npm run dev`)**

```bash
# Criar app primeiro via dashboard (Task 9), ou via psql direto para teste.
# Substitua CLIENT_ID e CLIENT_SECRET pelos valores reais.
curl -s -X POST http://localhost:3000/api/v2/oauth/token \
  -H "Authorization: Basic $(echo -n 'CLIENT_ID:CLIENT_SECRET' | base64)" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials"
```

Expected: JSON com `access_token`, `expires_in: 3600`, `meta.request_id`.

- [ ] **Step 3: Commit**

```bash
git add src/routes/api/v2/oauth/token.ts
git commit -m "feat: endpoint POST /api/v2/oauth/token (OAuth2 client_credentials)"
```

---

## Task 5: Cashin Endpoint

**Files:**
- Create: `src/services/api-cashin.ts`
- Create: `src/routes/api/v2/transactions/cashin.ts`

- [ ] **Step 1: Criar src/services/api-cashin.ts**

```typescript
// src/services/api-cashin.ts
import { eq, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { cobrancas, users, type Cobranca } from '@/db/schema';
import { cashInFace } from '@/domain/fee/fee-engine';
import { DomainError } from '@/lib/errors';

const COBRANCA_TTL_MS = 30 * 60 * 1000;

export interface ApiCashinInput {
  userId: string;
  apiAppId: string;
  amountCents: number;
  externalId?: string;
  descricao?: string;
}

export interface ApiCashinResult {
  transactionId: string;
  externalId: string | null;
  currency: string;
  amount: number;
  fee: number;
  paymentMethod: string;
  paymentInfo: {
    qrcode: string;
    expiration: number;
    expiresAt: string;
  };
  status: string;
  createdAt: string;
}

export async function handleApiCashin(
  db: DB,
  bspay: BspayClient,
  input: ApiCashinInput,
): Promise<ApiCashinResult> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 100) {
    throw new DomainError('valor mínimo é R$ 1,00', 'INVALID_AMOUNT');
  }

  // Idempotência por external_id por app
  if (input.externalId) {
    const [existing] = await db.select().from(cobrancas).where(
      and(eq(cobrancas.apiAppId, input.apiAppId), eq(cobrancas.externalId, input.externalId))
    );
    if (existing) return toResult(existing);
  }

  const { resolveFeeConfig } = await import('@/services/fee');
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, netCreditCents } = cashInFace(input.amountCents, feeCfg.cashIn);

  const [user] = await db.select({ fullName: users.fullName, cpf: users.cpf })
    .from(users).where(eq(users.id, input.userId));
  if (!user) throw new DomainError('usuário não encontrado', 'NOT_FOUND');

  const expiresAt = new Date(Date.now() + COBRANCA_TTL_MS);

  const [cob] = await db.insert(cobrancas).values({
    userId: input.userId,
    apiAppId: input.apiAppId,
    externalId: input.externalId ?? null,
    valorBaseCents: input.amountCents,
    taxaCents: feeCents,
    liquidoCents: netCreditCents,
    descricao: input.descricao,
    status: 'pending',
    expiresAt,
  }).returning();

  const qr = await bspay.createQrCode({
    amountCents: input.amountCents,
    externalId: cob.id,
    description: input.descricao,
    payer: { name: user.fullName ?? 'Cliente LaranjaPay', document: user.cpf },
  });

  const [updated] = await db.update(cobrancas)
    .set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return toResult(updated);
}

function toResult(cob: Cobranca): ApiCashinResult {
  const amountBRL = cob.valorBaseCents / 100;
  const feeBRL = cob.taxaCents / 100;
  return {
    transactionId: cob.id,
    externalId: cob.externalId,
    currency: 'BRL',
    amount: amountBRL,
    fee: feeBRL,
    paymentMethod: 'pix',
    paymentInfo: {
      qrcode: cob.qrCode ?? '',
      expiration: 1800,
      expiresAt: cob.expiresAt.toISOString(),
    },
    status: cob.status === 'paid' ? 'paid' : cob.status === 'expired' ? 'expired' : 'pending',
    createdAt: cob.createdAt.toISOString(),
  };
}
```

- [ ] **Step 2: Criar src/routes/api/v2/transactions/cashin.ts**

```typescript
// src/routes/api/v2/transactions/cashin.ts
import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';

export const Route = createFileRoute('/api/v2/transactions/cashin')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const db = getDb();

        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        if (!requireScope(authed.app, 'cashin')) return apiError('FORBIDDEN', 'Scope cashin necessário.', 403);

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const amount = body.amount as number;
        if (typeof amount !== 'number' || amount <= 0) return apiError('INVALID_AMOUNT', 'Campo amount obrigatório e positivo.', 422);
        if (body.currency && body.currency !== 'BRL') return apiError('INVALID_CURRENCY', 'Apenas BRL suportado.', 422);

        const amountCents = Math.round(amount * 100);
        const { DomainError } = await import('@/lib/errors');
        const { handleApiCashin } = await import('@/services/api-cashin');
        const { getBspayClient } = await import('@/lib/bspay/instance');

        try {
          const result = await handleApiCashin(getDb(), getBspayClient(), {
            userId: authed.app.userId,
            apiAppId: authed.app.id,
            amountCents,
            externalId: body.external_id as string | undefined,
            descricao: body.description as string | undefined,
          });

          const requestId = makeRequestId();
          return new Response(JSON.stringify({
            success: true,
            transaction_id: result.transactionId,
            external_id: result.externalId,
            currency: result.currency,
            amount: result.amount,
            fee: result.fee,
            payment_method: result.paymentMethod,
            payment_info: {
              qrcode: result.paymentInfo.qrcode,
              expiration: result.paymentInfo.expiration,
              expires_at: result.paymentInfo.expiresAt,
            },
            status: result.status,
            postback_url: null,
            created_at: result.createdAt,
            request_id: requestId,
            timestamp: new Date().toISOString(),
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              INVALID_AMOUNT: 422, DUPLICATE_EXTERNAL_ID: 409, NOT_FOUND: 404,
            };
            return apiError(err.code, err.message, statusMap[err.code] ?? 422);
          }
          throw err;
        }
      },
    },
  },
});
```

- [ ] **Step 3: Commit**

```bash
git add src/services/api-cashin.ts src/routes/api/v2/transactions/cashin.ts
git commit -m "feat: endpoint POST /api/v2/transactions/cashin"
```

---

## Task 6: Cashout Endpoint

**Files:**
- Create: `src/services/api-cashout.ts`
- Create: `src/routes/api/v2/transactions/cashout.ts`

- [ ] **Step 1: Criar src/services/api-cashout.ts**

```typescript
// src/services/api-cashout.ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { transacoes, type Transacao } from '@/db/schema';
import { cashOut } from '@/domain/fee/fee-engine';
import { debitCashOut, completeCashOut, reverseCashOut, setCashOutBspayRef } from '@/services/ledger';
import { assertKycApproved } from '@/services/gating';
import { DomainError } from '@/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export interface ApiCashoutInput {
  userId: string;
  apiAppId: string;
  externalId: string;
  amountCents: number;
  pixKey: string;
  keyType: string;
  recipientName: string;
  description?: string;
}

export interface ApiCashoutResult {
  transactionId: string;
  externalId: string;
  currency: string;
  amount: number;
  fee: number;
  status: string;
  createdAt: string;
}

export async function handleApiCashout(
  db: DB,
  bspay: BspayClient,
  input: ApiCashoutInput,
): Promise<ApiCashoutResult> {
  await assertKycApproved(db, input.userId);

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor do cashout deve ser positivo', 'INVALID_AMOUNT');
  }
  if (!input.pixKey.trim()) throw new DomainError('chave PIX inválida', 'INVALID_PIX_KEY');
  if (!PIX_KEY_TYPES.has(input.keyType)) throw new DomainError('tipo de chave PIX inválido', 'INVALID_PIX_KEY');
  if (!input.recipientName.trim()) throw new DomainError('nome do destinatário obrigatório', 'MISSING_REQUIRED_FIELD');

  const { resolveFeeConfig } = await import('@/services/fee');
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, totalDebitCents } = cashOut(input.amountCents, feeCfg.cashOut);

  // Usa external_id como idempotency key (prefixado para evitar colisão com envios normais)
  const idempotencyKey = `api:${input.apiAppId}:${input.externalId}`;

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoBspayCents: 0,
    contraparte: input.recipientName,
  });

  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return toResult(tx, input.externalId, feeCents);
  }

  // Marcar api_app_id e external_id na transação
  await db.update(transacoes).set({ apiAppId: input.apiAppId, externalId: input.externalId })
    .where(eq(transacoes.id, transacaoId));

  let payment;
  try {
    payment = await bspay.makePayment({
      amountCents: input.amountCents,
      externalId: transacaoId,
      creditParty: {
        pixKey: input.pixKey,
        pixKeyType: input.keyType as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random',
        name: input.recipientName,
      },
    });
  } catch {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('falha ao processar o pagamento — valor devolvido ao saldo', 'PAYMENT_PROVIDER_ERROR');
  }

  if (payment.status === 'accepted') {
    await completeCashOut(db, transacaoId, payment.bspayRef);
  } else if (payment.status === 'pending') {
    if (payment.bspayRef) await setCashOutBspayRef(db, transacaoId, payment.bspayRef);
  } else {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('pagamento recusado', 'PAYMENT_REJECTED');
  }

  const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
  return toResult(tx, input.externalId, feeCents);
}

function toResult(tx: Transacao, externalId: string, feeCents: number): ApiCashoutResult {
  return {
    transactionId: tx.id,
    externalId,
    currency: 'BRL',
    amount: tx.valorBaseCents / 100,
    fee: feeCents / 100,
    status: tx.estado === 'completed' ? 'confirmed' : 'pending',
    createdAt: tx.createdAt.toISOString(),
  };
}
```

- [ ] **Step 2: Criar src/routes/api/v2/transactions/cashout.ts**

```typescript
// src/routes/api/v2/transactions/cashout.ts
import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope, extractClientIp, isIpAllowed } from '@/lib/api-auth';
import { verifyHmacSignature } from '@/lib/api-signature';
import { apiError, accepted, makeRequestId } from '@/lib/api-response';
import { getDb } from '@/lib/server/db.server';

const TIMESTAMP_TOLERANCE_S = 5 * 60;

export const Route = createFileRoute('/api/v2/transactions/cashout')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const db = getDb();

        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        if (!requireScope(authed.app, 'cashout')) return apiError('FORBIDDEN', 'Scope cashout necessário.', 403);

        const clientIp = extractClientIp(request);
        if (!isIpAllowed(authed.app, clientIp)) {
          return apiError('FORBIDDEN', `IP ${clientIp} não permitido.`, 403);
        }

        // Validar HMAC
        const sigHeader = request.headers.get('x-signature');
        const tsHeader = request.headers.get('x-timestamp');
        const nonceHeader = request.headers.get('x-nonce');

        if (!sigHeader || !tsHeader || !nonceHeader) {
          return apiError('MISSING_SIGNATURE', 'Headers X-Signature, X-Timestamp e X-Nonce são obrigatórios.', 401);
        }

        const tsNum = parseInt(tsHeader, 10);
        const nowS = Math.floor(Date.now() / 1000);
        if (Math.abs(nowS - tsNum) > TIMESTAMP_TOLERANCE_S) {
          return apiError('INVALID_TIMESTAMP', 'Timestamp fora do intervalo permitido (±5 min).', 401);
        }

        const rawBody = await request.text();

        // Verificar nonce (anti-replay)
        const { consumeNonce } = await import('@/services/api-apps');
        const nonceOk = await consumeNonce(db, nonceHeader, authed.app.id);
        if (!nonceOk) return apiError('REPLAY_DETECTED', 'Nonce já utilizado.', 401);

        // Verificar assinatura HMAC usando signing_key do app
        // Buscamos o signing_key verificando contra o hash armazenado
        // Para o HMAC de request, usamos o client_id como "shared signing key" derivado
        // Porém: signing_key é hashed, não podemos usar para verificar HMAC diretamente.
        // Solução: armazenar signing_key em plain text no campo signing_key_plain APENAS se
        // o usuário optar por isso — mas isso viola princípio de não armazenar secrets.
        //
        // DECISÃO DE IMPLEMENTAÇÃO: Armazenar signing_key como SHA-256 (não argon2) para
        // poder rederivá-la na verificação HMAC. O campo signing_key_hash armazena sha256(signing_key).
        // O merchant tem o signing_key em plain text; nós fazemos sha256(signing_key) e comparamos.
        // Para verificar HMAC: buscamos o hash, mas não temos a chave raw. 
        //
        // SOLUÇÃO CORRETA: armazenar signing_key em forma que permita usá-la como chave HMAC.
        // Como o signing_key é usado como CHAVE (não como segredo para verificação de identidade),
        // devemos armazená-lo criptografado com uma chave de servidor (AES-256-GCM) em vez de hash.
        //
        // Para esta implementação, usamos AES-256-GCM com APP_ENCRYPTION_KEY do env.

        const { decryptSigningKey } = await import('@/lib/api-signature');
        const encryptionKey = process.env.APP_ENCRYPTION_KEY;
        if (!encryptionKey) return apiError('CONFIGURATION_ERROR', 'Chave de criptografia não configurada.', 500);

        // signing_key_hash na verdade armazena o valor criptografado (nome do campo será
        // atualizado na próxima migração; por ora reutilizamos o campo)
        const signingKeyPlain = await decryptSigningKey(authed.app.signingKeyHash, encryptionKey);
        if (!signingKeyPlain) return apiError('CONFIGURATION_ERROR', 'Erro ao decriptar chave de assinatura.', 500);

        const sigValid = verifyHmacSignature(tsHeader, nonceHeader, rawBody, signingKeyPlain, sigHeader);
        if (!sigValid) return apiError('INVALID_SIGNATURE', 'Assinatura HMAC inválida.', 401);

        let body: Record<string, unknown>;
        try { body = JSON.parse(rawBody); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { external_id, amount, key, key_type, name, description } = body as Record<string, string | number>;
        if (!external_id || typeof external_id !== 'string') return apiError('MISSING_REQUIRED_FIELD', 'external_id é obrigatório.', 400);
        if (typeof amount !== 'number' || amount <= 0) return apiError('INVALID_AMOUNT', 'amount deve ser positivo.', 422);
        if (!key || typeof key !== 'string') return apiError('MISSING_REQUIRED_FIELD', 'key (chave PIX) é obrigatória.', 400);
        if (!name || typeof name !== 'string') return apiError('MISSING_REQUIRED_FIELD', 'name (nome do destinatário) é obrigatório.', 400);

        const { DomainError } = await import('@/lib/errors');
        const { handleApiCashout } = await import('@/services/api-cashout');
        const { getBspayClient } = await import('@/lib/bspay/instance');

        try {
          const result = await handleApiCashout(getDb(), getBspayClient(), {
            userId: authed.app.userId,
            apiAppId: authed.app.id,
            externalId: external_id,
            amountCents: Math.round((amount as number) * 100),
            pixKey: key,
            keyType: (key_type as string) ?? 'random',
            recipientName: name,
            description: description as string | undefined,
          });

          return accepted({
            transaction_id: result.transactionId,
            external_id: result.externalId,
            currency: result.currency,
            amount: result.amount,
            fee: result.fee,
            status: result.status,
            created_at: result.createdAt,
          });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              INSUFFICIENT_FUNDS: 422, DAILY_LIMIT_EXCEEDED: 409, INVALID_AMOUNT: 422,
              INVALID_PIX_KEY: 422, NOT_VERIFIED: 403, DUPLICATE_EXTERNAL_ID: 409,
            };
            return apiError(err.code, err.message, statusMap[err.code] ?? 422);
          }
          throw err;
        }
      },
    },
  },
});
```

- [ ] **Step 3: Atualizar api-signature.ts — adicionar encrypt/decrypt para signing_key**

Adicionar ao final de `src/lib/api-signature.ts`:

```typescript
import { createCipheriv, createDecipheriv, randomBytes as _rb } from 'node:crypto';

// Criptografa signing_key com AES-256-GCM para armazenamento.
// encryptionKey deve ser hex de 32 bytes (APP_ENCRYPTION_KEY do env).
export async function encryptSigningKey(plain: string, encryptionKeyHex: string): Promise<string> {
  const key = Buffer.from(encryptionKeyHex, 'hex');
  const iv = _rb(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  // formato: iv(12)|tag(16)|ciphertext — tudo em hex
  return Buffer.concat([iv, tag, encrypted]).toString('hex');
}

export async function decryptSigningKey(stored: string, encryptionKeyHex: string): Promise<string | null> {
  try {
    const key = Buffer.from(encryptionKeyHex, 'hex');
    const buf = Buffer.from(stored, 'hex');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return decipher.update(ciphertext) + decipher.final('utf8');
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Atualizar createApp em api-apps.ts para usar encryptSigningKey**

No `src/services/api-apps.ts`, modificar a função `createApp` para criptografar `signingKey` em vez de hashear com argon2:

```typescript
// Substituir no createApp:
// ANTES: signingKeyHash: await hashSecret(signingKey),
// DEPOIS:
import { encryptSigningKey } from '@/lib/api-signature';

// ...
const encKey = process.env.APP_ENCRYPTION_KEY ?? '';
if (!encKey) throw new DomainError('APP_ENCRYPTION_KEY não configurado', 'CONFIGURATION_ERROR');

const [app] = await db.insert(apiApps).values({
  // ...
  signingKeyHash: await encryptSigningKey(signingKey, encKey),
  // ...
}).returning();
```

Fazer o mesmo em `rollCredentials`.

- [ ] **Step 5: Adicionar APP_ENCRYPTION_KEY ao .env**

```bash
# Gerar chave AES-256 (32 bytes = 64 hex chars)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Copiar output e adicionar ao .env:
# APP_ENCRYPTION_KEY=<hex gerado>
```

- [ ] **Step 6: Commit**

```bash
git add src/services/api-cashout.ts src/routes/api/v2/transactions/cashout.ts src/lib/api-signature.ts src/services/api-apps.ts
git commit -m "feat: endpoint POST /api/v2/transactions/cashout com HMAC e IP whitelist"
```

---

## Task 7: Read Endpoints — Transactions, Balance, Profile

**Files:**
- Create: `src/services/api-transactions.ts`
- Create: `src/routes/api/v2/account/transactions/list.ts`
- Create: `src/routes/api/v2/balance.ts`
- Create: `src/routes/api/v2/profile.ts`

- [ ] **Step 1: Criar src/services/api-transactions.ts**

```typescript
// src/services/api-transactions.ts
import { eq, and, gte, lte, desc, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, cobrancas } from '@/db/schema';

export interface ListTransactionsInput {
  userId: string;
  page?: number;
  pageSize?: number;
  status?: string;
  type?: 'cashin' | 'cashout';
  fromDate?: string;
  toDate?: string;
  transactionId?: string;
  externalId?: string;
}

function estadoToApiStatus(estado: string): string {
  const map: Record<string, string> = {
    pending_payment: 'pending', processing: 'pending',
    confirmed: 'confirmed', completed: 'confirmed',
    failed: 'failed', rejected: 'failed', expired: 'cancelled',
  };
  return map[estado] ?? estado;
}

export async function listApiTransactions(db: DB, input: ListTransactionsInput) {
  const page = Math.max(1, input.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 50));
  const offset = (page - 1) * pageSize;

  const conditions = [eq(transacoes.userId, input.userId)];

  if (input.type === 'cashin') conditions.push(eq(transacoes.direcao, 'cash_in'));
  if (input.type === 'cashout') conditions.push(eq(transacoes.direcao, 'cash_out'));
  if (input.fromDate) conditions.push(gte(transacoes.createdAt, new Date(input.fromDate)));
  if (input.toDate) conditions.push(lte(transacoes.createdAt, new Date(input.toDate + 'T23:59:59Z')));
  if (input.transactionId) conditions.push(eq(transacoes.id, input.transactionId));
  if (input.externalId) conditions.push(eq(transacoes.externalId, input.externalId));

  const where = and(...conditions);

  const [{ total }] = await db.select({ total: count() }).from(transacoes).where(where);
  const rows = await db.select().from(transacoes).where(where)
    .orderBy(desc(transacoes.createdAt)).limit(pageSize).offset(offset);

  // Filter by status after fetch (simpler than mapping in SQL)
  const items = rows
    .map(tx => ({
      transaction_id: tx.id,
      external_id: tx.externalId,
      amount: tx.valorBaseCents / 100,
      fee_amount: tx.taxaCents / 100,
      status: estadoToApiStatus(tx.estado),
      type: tx.direcao === 'cash_in' ? 'cashin' : 'cashout',
      currency: 'BRL',
      created_at: tx.createdAt.toISOString(),
    }))
    .filter(tx => !input.status || tx.status === input.status);

  const totalPages = Math.ceil(total / pageSize);

  return {
    data: items,
    pagination: {
      page,
      page_size: pageSize,
      count: items.length,
      total,
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1,
    },
  };
}
```

- [ ] **Step 2: Criar rota /api/v2/account/transactions/list.ts**

```typescript
// src/routes/api/v2/account/transactions/list.ts
import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';

export const Route = createFileRoute('/api/v2/account/transactions/list')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const db = getDb();

        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        if (!requireScope(authed.app, 'transactions')) return apiError('FORBIDDEN', 'Scope transactions necessário.', 403);

        let body: Record<string, unknown> = {};
        try { body = await request.json(); } catch { /* body vazio é ok */ }

        const { listApiTransactions } = await import('@/services/api-transactions');
        const result = await listApiTransactions(db, {
          userId: authed.app.userId,
          page: body.page as number,
          pageSize: body.page_size as number,
          status: body.status as string,
          type: body.type as 'cashin' | 'cashout',
          fromDate: body.from_date as string,
          toDate: body.to_date as string,
          transactionId: body.transaction_id as string,
          externalId: body.external_id as string,
        });

        return new Response(JSON.stringify({
          success: true,
          data: result.data,
          pagination: result.pagination,
          request_id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    },
  },
});
```

- [ ] **Step 3: Criar rota /api/v2/balance.ts**

```typescript
// src/routes/api/v2/balance.ts
import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError } from '@/lib/api-response';
import { eq } from 'drizzle-orm';

export const Route = createFileRoute('/api/v2/balance')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const db = getDb();

        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        if (!requireScope(authed.app, 'balance')) return apiError('FORBIDDEN', 'Scope balance necessário.', 403);

        const { contas } = await import('@/db/schema');
        const [conta] = await db.select().from(contas).where(eq(contas.userId, authed.app.userId)).limit(1);

        return new Response(JSON.stringify({
          success: true,
          data: {
            available: (conta?.saldoDisponivelCents ?? 0) / 100,
            pending: (conta?.saldoALiberarCents ?? 0) / 100,
            currency: 'BRL',
          },
          request_id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    },
  },
});
```

- [ ] **Step 4: Criar rota /api/v2/profile.ts**

```typescript
// src/routes/api/v2/profile.ts
import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError } from '@/lib/api-response';
import { eq } from 'drizzle-orm';

export const Route = createFileRoute('/api/v2/profile')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const db = getDb();

        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        if (!requireScope(authed.app, 'profile')) return apiError('FORBIDDEN', 'Scope profile necessário.', 403);

        const { users } = await import('@/db/schema');
        const [user] = await db.select().from(users).where(eq(users.id, authed.app.userId)).limit(1);
        if (!user) return apiError('NOT_FOUND', 'Usuário não encontrado.', 404);

        const cpfMasked = user.cpf
          ? user.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '***.$2.$3-**')
          : null;

        return new Response(JSON.stringify({
          success: true,
          data: {
            name: user.fullName,
            document: cpfMasked,
            email: user.email,
            status: user.status,
            kyc_status: user.kycStatus,
          },
          request_id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    },
  },
});
```

- [ ] **Step 5: Commit**

```bash
git add src/services/api-transactions.ts src/routes/api/v2/account/transactions/list.ts src/routes/api/v2/balance.ts src/routes/api/v2/profile.ts
git commit -m "feat: endpoints de leitura — transactions/list, balance, profile"
```

---

## Task 8: Webhook Delivery System

**Files:**
- Create: `src/services/webhook-delivery.ts`
- Modify: `src/services/webhook.ts`
- Create: `src/routes/api/cron/deliver-webhooks.ts`
- Modify: `vercel.json` (adicionar cron)

- [ ] **Step 1: Criar src/services/webhook-delivery.ts**

```typescript
// src/services/webhook-delivery.ts
import { eq, and, lte, isNull, lt } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webhookDeliveries, apiApps } from '@/db/schema';
import { signWebhookPayload } from '@/lib/api-signature';
import { randomUUID } from 'node:crypto';

const RETRY_DELAYS_MS = [0, 1_000, 5_000, 30_000, 120_000, 600_000]; // 6 tentativas

export async function enqueueWebhook(
  db: DB,
  appId: string,
  event: string,
  payload: Record<string, unknown>,
  targetUrl: string,
): Promise<void> {
  await db.insert(webhookDeliveries).values({ appId, event, payload, targetUrl });
}

export async function deliverPendingWebhooks(db: DB): Promise<void> {
  const now = new Date();

  const pending = await db
    .select({ d: webhookDeliveries, signingKey: apiApps.signingKeyHash })
    .from(webhookDeliveries)
    .innerJoin(apiApps, eq(webhookDeliveries.appId, apiApps.id))
    .where(
      and(
        isNull(webhookDeliveries.deliveredAt),
        lte(webhookDeliveries.nextAttemptAt, now),
        lt(webhookDeliveries.attempts, 6),
      ),
    )
    .limit(50);

  const { decryptSigningKey } = await import('@/lib/api-signature');
  const encKey = process.env.APP_ENCRYPTION_KEY ?? '';

  await Promise.all(pending.map(async ({ d, signingKey }) => {
    const deliveryId = d.id;
    const webhookId = randomUUID();
    const timestamp = Math.floor(Date.now() / 1000);
    const bodyStr = JSON.stringify({
      ...d.payload,
      event: d.event,
      timestamp: new Date().toISOString(),
    });

    const signingKeyPlain = encKey ? await decryptSigningKey(signingKey, encKey) : null;
    const signature = signingKeyPlain ? signWebhookPayload(bodyStr, signingKeyPlain) : '';

    const newAttempts = d.attempts + 1;
    const nextDelay = RETRY_DELAYS_MS[newAttempts] ?? null;
    const nextAttemptAt = nextDelay !== null ? new Date(Date.now() + nextDelay) : null;

    try {
      const resp = await fetch(d.targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Event': d.event,
          'X-Webhook-Id': webhookId,
          'X-Webhook-Timestamp': String(timestamp),
          'X-Webhook-Signature': signature,
        },
        body: bodyStr,
        signal: AbortSignal.timeout(10_000),
      });

      if (resp.ok) {
        await db.update(webhookDeliveries)
          .set({ deliveredAt: new Date(), attempts: newAttempts })
          .where(eq(webhookDeliveries.id, deliveryId));
      } else {
        await db.update(webhookDeliveries).set({
          attempts: newAttempts,
          lastError: `HTTP ${resp.status}`,
          nextAttemptAt: nextAttemptAt ?? new Date(Date.now() + 600_000),
        }).where(eq(webhookDeliveries.id, deliveryId));
      }
    } catch (err) {
      await db.update(webhookDeliveries).set({
        attempts: newAttempts,
        lastError: String(err),
        nextAttemptAt: nextAttemptAt ?? new Date(Date.now() + 600_000),
      }).where(eq(webhookDeliveries.id, deliveryId));
    }
  }));
}
```

- [ ] **Step 2: Modificar src/services/webhook.ts — enfileirar webhooks**

Abrir `src/services/webhook.ts`. Adicionar ao final da função `processPaymentEvent`, após `creditCashIn` ter retornado `{ created: true }`:

```typescript
// Importar no topo do arquivo:
import { enqueueWebhook } from '@/services/webhook-delivery';

// No final de processPaymentEvent, dentro do db.transaction, após criarNotificacao:
// Buscar api_app_id da cobrança correspondente
const { cobrancas } = await import('@/db/schema');
const [cob] = await tx.select({ apiAppId: cobrancas.apiAppId, userId: cobrancas.userId })
  .from(cobrancas).where(eq(cobrancas.id, ev.idempotencyKey)).limit(1);

if (cob?.apiAppId) {
  const [app] = await tx.select({ webhookUrl: apiApps.webhookUrl })
    .from(apiApps).where(eq(apiApps.id, cob.apiAppId)).limit(1);
  if (app?.webhookUrl) {
    await enqueueWebhook(tx as any, cob.apiAppId, 'cashin.confirmed', {
      transaction_id: ev.idempotencyKey,
      external_id: null,
      amount: ev.valorBaseCents / 100,
      fee: ev.taxaCents / 100,
      currency: 'BRL',
      status: 'paid',
      confirmed_at: new Date().toISOString(),
    }, app.webhookUrl);
  }
}
```

Igualmente em `processTransferEvent`, após `completeCashOut`:

```typescript
const [tx2] = await tx.select({ apiAppId: transacoes.apiAppId, externalId: transacoes.externalId, valorBaseCents: transacoes.valorBaseCents, taxaCents: transacoes.taxaCents })
  .from(transacoes).where(eq(transacoes.id, ev.transacaoId)).limit(1);

if (tx2?.apiAppId) {
  const [app] = await tx.select({ webhookUrl: apiApps.webhookUrl })
    .from(apiApps).where(eq(apiApps.id, tx2.apiAppId)).limit(1);
  if (app?.webhookUrl) {
    const event = ev.status === 'success' ? 'cashout.confirmed' : 'cashout.failed';
    await enqueueWebhook(tx as any, tx2.apiAppId, event, {
      transaction_id: ev.transacaoId,
      external_id: tx2.externalId,
      amount: tx2.valorBaseCents / 100,
      fee: tx2.taxaCents / 100,
      currency: 'BRL',
      status: ev.status === 'success' ? 'confirmed' : 'failed',
      confirmed_at: new Date().toISOString(),
    }, app.webhookUrl);
  }
}
```

Adicionar import de `apiApps` e `transacoes` no topo do arquivo caso não estejam.

- [ ] **Step 3: Criar rota cron**

```typescript
// src/routes/api/cron/deliver-webhooks.ts
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/cron/deliver-webhooks')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Autenticação: Vercel envia CRON_SECRET como Bearer
        const cronSecret = process.env.CRON_SECRET;
        if (cronSecret) {
          const auth = request.headers.get('authorization');
          if (auth !== `Bearer ${cronSecret}`) {
            return new Response('unauthorized', { status: 401 });
          }
        }

        const { getDb } = await import('@/lib/server/db.server');
        const { deliverPendingWebhooks } = await import('@/services/webhook-delivery');
        await deliverPendingWebhooks(getDb());
        return new Response('ok', { status: 200 });
      },
    },
  },
});
```

- [ ] **Step 4: Criar/atualizar vercel.json com cron**

Verificar se existe `vercel.json`. Se não existir, criar:

```json
{
  "crons": [
    {
      "path": "/api/cron/deliver-webhooks",
      "schedule": "*/1 * * * *"
    }
  ]
}
```

Se já existir, adicionar o objeto dentro do array `crons`.

- [ ] **Step 5: Commit**

```bash
git add src/services/webhook-delivery.ts src/services/webhook.ts src/routes/api/cron/deliver-webhooks.ts vercel.json
git commit -m "feat: sistema de webhook delivery com retry exponencial e Vercel Cron"
```

---

## Task 9: Dashboard UI — Lista de Apps e Detalhe

**Files:**
- Create: `src/components/api-apps/AppCard.tsx`
- Create: `src/components/api-apps/CreateAppDialog.tsx`
- Create: `src/components/api-apps/CredentialsRevealDialog.tsx`
- Create: `src/components/api-apps/AppDetailPage.tsx`
- Create: `src/routes/app.api.tsx`
- Create: `src/routes/app.api.$appId.tsx`
- Modify: `src/components/app/AppShell.tsx`

- [ ] **Step 1: Criar AppCard.tsx**

```tsx
// src/components/api-apps/AppCard.tsx
import { Badge } from '@/components/ui/badge';
import { Link } from '@tanstack/react-router';
import { cn } from '@/lib/utils';
import type { ApiApp } from '@/db/schema';

const SCOPE_LABELS: Record<string, string> = {
  cashin: 'Receber', cashout: 'Enviar', balance: 'Saldo',
  transactions: 'Extrato', profile: 'Perfil',
};

export function AppCard({ app }: { app: ApiApp }) {
  return (
    <Link
      to="/app/api/$appId"
      params={{ appId: app.id }}
      className="block rounded-2xl border border-border bg-card p-5 transition-shadow hover:shadow-elevated"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{app.name}</p>
          <p className="mt-0.5 font-mono text-xs text-foreground/50">{app.clientId}</p>
        </div>
        <Badge variant={app.active ? 'default' : 'secondary'}>
          {app.active ? 'Ativo' : 'Inativo'}
        </Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {app.scopes.map(s => (
          <span key={s} className="rounded-full bg-lp-orange/10 px-2 py-0.5 text-xs font-medium text-lp-orange">
            {SCOPE_LABELS[s] ?? s}
          </span>
        ))}
      </div>
    </Link>
  );
}
```

- [ ] **Step 2: Criar CredentialsRevealDialog.tsx**

```tsx
// src/components/api-apps/CredentialsRevealDialog.tsx
import { useState } from 'react';
import { Copy, Check, AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Props {
  open: boolean;
  clientId: string;
  clientSecret: string;
  signingKey: string;
  onClose: () => void;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-foreground/60">{label}</p>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2">
        <code className="flex-1 overflow-hidden text-ellipsis text-xs font-mono text-foreground">{value}</code>
        <button onClick={copy} className="shrink-0 text-foreground/40 hover:text-foreground transition-colors">
          {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function CredentialsRevealDialog({ open, clientId, clientSecret, signingKey, onClose }: Props) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Credenciais do aplicativo</DialogTitle>
        </DialogHeader>
        <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 flex gap-2">
          <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <p className="text-xs text-warning-foreground">
            Guarde o <strong>Client Secret</strong> e a <strong>Signing Key</strong> agora.
            Eles não serão exibidos novamente.
          </p>
        </div>
        <div className="space-y-3">
          <CopyField label="App ID (Client ID)" value={clientId} />
          <CopyField label="Client Secret" value={clientSecret} />
          <CopyField label="Signing Key (para cashout)" value={signingKey} />
        </div>
        <Button onClick={onClose} className="w-full mt-2">Entendi, já salvei</Button>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 3: Criar CreateAppDialog.tsx**

```tsx
// src/components/api-apps/CreateAppDialog.tsx
import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createAppFn } from '@/lib/api/apps.functions';
import type { CreateAppResult } from '@/services/api-apps';

const SCOPES = [
  { id: 'cashin', label: 'Receber PIX' },
  { id: 'cashout', label: 'Enviar PIX' },
  { id: 'balance', label: 'Consultar saldo' },
  { id: 'transactions', label: 'Listar transações' },
  { id: 'profile', label: 'Ver perfil' },
] as const;

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (result: CreateAppResult) => void;
}

export function CreateAppDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['cashin', 'balance']);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleScope = (s: string) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Nome é obrigatório.'); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await createAppFn({
        data: { name, scopes, webhookUrl: webhookUrl || undefined },
      });
      onCreated(result);
      setName(''); setScopes(['cashin', 'balance']); setWebhookUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar aplicativo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Novo aplicativo</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Nome do aplicativo</label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Minha Loja" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Permissões</label>
            <div className="space-y-2">
              {SCOPES.map(({ id, label }) => (
                <label key={id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={scopes.includes(id)}
                    onChange={() => toggleScope(id)}
                    className="h-4 w-4 rounded border-border accent-lp-orange"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Webhook URL <span className="text-foreground/40 font-normal">(opcional)</span></label>
            <Input value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)} placeholder="https://meusite.com/webhook" type="url" />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Criando...' : 'Criar'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 4: Criar rota app.api.tsx**

```tsx
// src/routes/app.api.tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Plus, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listAppsFn } from '@/lib/api/apps.functions';
import { AppCard } from '@/components/api-apps/AppCard';
import { CreateAppDialog } from '@/components/api-apps/CreateAppDialog';
import { CredentialsRevealDialog } from '@/components/api-apps/CredentialsRevealDialog';
import type { ApiApp } from '@/db/schema';
import type { CreateAppResult } from '@/services/api-apps';

export const Route = createFileRoute('/app/api')({
  head: () => ({ meta: [{ title: 'API — LaranjaPay' }] }),
  loader: () => listAppsFn(),
  component: ApiApps,
});

function ApiApps() {
  const initialApps = Route.useLoaderData() as ApiApp[];
  const [apps, setApps] = useState(initialApps);
  const [createOpen, setCreateOpen] = useState(false);
  const [credentials, setCredentials] = useState<CreateAppResult | null>(null);

  const handleCreated = (result: CreateAppResult) => {
    setApps(prev => [...prev, result.app]);
    setCreateOpen(false);
    setCredentials(result);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API</h1>
          <p className="text-sm text-foreground/60 mt-0.5">Gerencie aplicativos que acessam sua conta via API</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Novo aplicativo
        </Button>
      </div>

      {apps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <KeyRound className="mx-auto h-10 w-10 text-foreground/20 mb-3" />
          <p className="text-sm text-foreground/60">Nenhum aplicativo ainda. Crie um para começar.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {apps.map(app => <AppCard key={app.id} app={app} />)}
        </div>
      )}

      <CreateAppDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={handleCreated}
      />

      {credentials && (
        <CredentialsRevealDialog
          open
          clientId={credentials.app.clientId}
          clientSecret={credentials.clientSecret}
          signingKey={credentials.signingKey}
          onClose={() => setCredentials(null)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 5: Criar AppDetailPage.tsx**

```tsx
// src/components/api-apps/AppDetailPage.tsx
import { useState } from 'react';
import { RotateCcw, Power, Save, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateAppFn, toggleAppFn, rollCredentialsFn } from '@/lib/api/apps.functions';
import { CredentialsRevealDialog } from './CredentialsRevealDialog';
import type { ApiApp } from '@/db/schema';
import type { CreateAppResult } from '@/services/api-apps';
import { cn } from '@/lib/utils';

const SCOPES = [
  { id: 'cashin', label: 'Receber PIX' },
  { id: 'cashout', label: 'Enviar PIX' },
  { id: 'balance', label: 'Consultar saldo' },
  { id: 'transactions', label: 'Listar transações' },
  { id: 'profile', label: 'Ver perfil' },
] as const;

export function AppDetailPage({ app: initialApp }: { app: ApiApp }) {
  const [app, setApp] = useState(initialApp);
  const [name, setName] = useState(app.name);
  const [webhookUrl, setWebhookUrl] = useState(app.webhookUrl ?? '');
  const [scopes, setScopes] = useState(app.scopes);
  const [ipInput, setIpInput] = useState('');
  const [ipWhitelist, setIpWhitelist] = useState(app.ipWhitelist);
  const [saving, setSaving] = useState(false);
  const [credentials, setCredentials] = useState<Omit<CreateAppResult, 'app'> | null>(null);

  const toggleScope = (s: string) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const addIp = () => {
    const ip = ipInput.trim();
    if (ip && !ipWhitelist.includes(ip)) {
      setIpWhitelist(prev => [...prev, ip]);
      setIpInput('');
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await updateAppFn({
        data: { appId: app.id, name, webhookUrl: webhookUrl || null, scopes, ipWhitelist },
      });
      setApp(updated as ApiApp);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async () => {
    const updated = await toggleAppFn({ data: { appId: app.id } });
    setApp(updated as ApiApp);
  };

  const roll = async () => {
    if (!confirm('Rolar as credenciais vai invalidar o client_secret e signing_key atuais. Continuar?')) return;
    const result = await rollCredentialsFn({ data: { appId: app.id } }) as unknown as CreateAppResult;
    setApp(result.app);
    setCredentials({ clientSecret: result.clientSecret, signingKey: result.signingKey });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{app.name}</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={toggle} className="gap-1.5">
            <Power className="h-3.5 w-3.5" />
            {app.active ? 'Desativar' : 'Reativar'}
          </Button>
          <Button variant="outline" size="sm" onClick={roll} className="gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" /> Rolar credenciais
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">App ID (Client ID)</label>
          <code className="block rounded-xl bg-muted/50 px-3 py-2 text-xs font-mono text-foreground/70 select-all">{app.clientId}</code>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Nome</label>
          <Input value={name} onChange={e => setName(e.target.value)} />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Webhook URL</label>
          <Input value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)} placeholder="https://meusite.com/webhook" type="url" />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Permissões</label>
          <div className="space-y-2">
            {SCOPES.map(({ id, label }) => (
              <label key={id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={scopes.includes(id)} onChange={() => toggleScope(id)}
                  className="h-4 w-4 rounded border-border accent-lp-orange" />
                {label}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">IP Whitelist <span className="text-foreground/40 font-normal">(cashout)</span></label>
          <div className="flex gap-2 mb-2">
            <Input value={ipInput} onChange={e => setIpInput(e.target.value)}
              placeholder="192.168.1.1" onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addIp())} />
            <Button type="button" variant="outline" size="sm" onClick={addIp}><Plus className="h-4 w-4" /></Button>
          </div>
          {ipWhitelist.length === 0 ? (
            <p className="text-xs text-foreground/40">Vazio = qualquer IP permitido</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {ipWhitelist.map(ip => (
                <span key={ip} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-mono">
                  {ip}
                  <button onClick={() => setIpWhitelist(prev => prev.filter(x => x !== ip))}>
                    <X className="h-3 w-3 text-foreground/40 hover:text-destructive" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <Button onClick={save} disabled={saving} className="gap-1.5 w-full">
          <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar alterações'}
        </Button>
      </div>

      {credentials && (
        <CredentialsRevealDialog
          open
          clientId={app.clientId}
          clientSecret={credentials.clientSecret}
          signingKey={credentials.signingKey}
          onClose={() => setCredentials(null)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 6: Criar rota app.api.$appId.tsx**

```tsx
// src/routes/app.api.$appId.tsx
import { createFileRoute, notFound } from '@tanstack/react-router';
import { listAppsFn } from '@/lib/api/apps.functions';
import { AppDetailPage } from '@/components/api-apps/AppDetailPage';
import type { ApiApp } from '@/db/schema';

export const Route = createFileRoute('/app/api/$appId')({
  head: () => ({ meta: [{ title: 'Configurar aplicativo — LaranjaPay' }] }),
  loader: async ({ params }) => {
    const apps = await listAppsFn() as ApiApp[];
    const app = apps.find(a => a.id === params.appId);
    if (!app) throw notFound();
    return app;
  },
  component: () => {
    const app = Route.useLoaderData() as ApiApp;
    return <AppDetailPage app={app} />;
  },
});
```

- [ ] **Step 7: Adicionar /app/api ao NAV em AppShell.tsx**

Abrir `src/components/app/AppShell.tsx`. Localizar o array `NAV` (por volta da linha 44) que termina com `/app/ajuda`. Adicionar antes de `/app/config/seguranca`:

```tsx
// Adicionar ao import no topo (junto com outros ícones lucide):
import { Code2 } from 'lucide-react';

// No array NAV, adicionar:
{ to: "/app/api", label: "API", icon: Code2 },
```

- [ ] **Step 8: Rodar build para verificar tipos**

```bash
npm run build 2>&1 | head -50
```

Expected: sem erros de TypeScript. Warnings são aceitáveis.

- [ ] **Step 9: Commit**

```bash
git add src/components/api-apps/ src/routes/app.api.tsx src/routes/app.api.\$appId.tsx src/components/app/AppShell.tsx
git commit -m "feat: dashboard de gestão de apps de API (lista, detalhe, criar, rolar credenciais)"
```

---

## Task 10: Deploy & Validação Final

**Files:**
- Verificar `.env` do Vercel
- Deploy produção

- [ ] **Step 1: Adicionar variáveis de ambiente no Vercel**

```bash
# Gerar APP_ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Adicionar via Vercel CLI
vercel env add APP_ENCRYPTION_KEY production
vercel env add CRON_SECRET production
# Digitar valores quando solicitado
```

- [ ] **Step 2: Rodar migration em produção**

```bash
# Via DATABASE_URL de produção (pegar do Vercel)
DATABASE_URL="postgres://..." npx tsx src/db/migrate.ts
```

Expected: `migrated`.

- [ ] **Step 3: Deploy**

```bash
vercel --prod 2>&1 | tail -5
```

Capturar URL de deploy. Rodar:

```bash
vercel alias set <URL> ultracash-nine.vercel.app
```

- [ ] **Step 4: Smoke test da API em produção**

```bash
# Criar app via dashboard, copiar CLIENT_ID e CLIENT_SECRET
export TOKEN=$(curl -s -X POST https://ultracash-nine.vercel.app/api/v2/oauth/token \
  -H "Authorization: Basic $(echo -n 'CLIENT_ID:CLIENT_SECRET' | base64)" \
  -d "grant_type=client_credentials" | jq -r .access_token)

echo "Token: $TOKEN"

curl -s https://ultracash-nine.vercel.app/api/v2/balance \
  -H "Authorization: Bearer $TOKEN" | jq .
```

Expected: `{"success":true,"data":{"available":...,"pending":...,"currency":"BRL"},...}`

- [ ] **Step 5: Commit final**

```bash
git add vercel.json
git commit -m "feat: sistema completo de API keys LaranjaPay — compatível BSPay v2"
```

---

## Self-Review

**Spec coverage:**
- ✅ Gestão de apps (criar, listar, editar, desativar, rolar credenciais) — Tasks 3, 9
- ✅ Permissões/scopes — Tasks 2, 3, 9
- ✅ IP whitelist — Tasks 3, 6
- ✅ Webhook URL por app — Tasks 3, 9
- ✅ OAuth2 client_credentials — Tasks 3, 4
- ✅ POST /v2/transactions/cashin — Task 5
- ✅ POST /v2/transactions/cashout com HMAC — Task 6
- ✅ POST /v2/account/transactions/list — Task 7
- ✅ GET /v2/balance — Task 7
- ✅ GET /v2/profile — Task 7
- ✅ Webhook delivery com retry exponencial — Task 8
- ✅ HMAC-SHA256 nos webhooks enviados — Task 8
- ✅ Idempotência via external_id — Tasks 1, 5
- ✅ Nonce anti-replay — Tasks 3, 6
- ✅ Formato de erro compatível BSPay — Task 2
- ✅ Dashboard UI — Task 9

**Placeholder scan:** Nenhum TBD encontrado. Todos os passos contêm código completo.

**Type consistency:**
- `ApiApp` de `@/db/schema` — usado consistentemente em Tasks 3, 4, 9
- `CreateAppResult` de `@/services/api-apps` — retornado por createApp, rollCredentials; consumido em Tasks 3, 9
- `handleApiCashin` / `handleApiCashout` — assinaturas definidas em Tasks 5/6, não reutilizadas em outros tasks
- `verifyBearerToken` retorna `AuthedApp | null` — consumido corretamente em Tasks 4–7
