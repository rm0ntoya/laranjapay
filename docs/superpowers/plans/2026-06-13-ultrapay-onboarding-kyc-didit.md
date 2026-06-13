# UltraPay — Plano 2: Onboarding & KYC com Didit — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar cadastro, login com sessão segura, e verificação de identidade (KYC completo: documento + selfie + liveness) terceirizada na **Didit** via modelo "criar sessão server-side → redirect para UI hospedada → resultado por webhook", com gating server-side que bloqueia transações até a conta estar aprovada.

**Architecture:** Reaproveita os serviços de domínio do Plano 1 (`signup`, `login`). Adiciona um adapter HTTP para a Didit (criar sessão + verificar assinatura de webhook), uma tabela `kyc_sessions`, um serviço `kyc` (start + processamento idempotente de webhook + mapeamento de status), um helper de gating (`assertKycApproved`), e a camada de rotas Next.js (App Router): API de start, webhook receiver, e as telas de onboarding. Documentos ficam na Didit (não armazenamos PII de documento). Webhook autenticado por HMAC-SHA256 sobre o corpo bruto + janela de timestamp.

**Tech Stack:** Next.js 16 (App Router, Route Handlers), TypeScript, Drizzle ORM, Postgres (Neon), Vitest, `zod`, `iron-session` (sessão em cookie httpOnly assinado), Tailwind + shadcn/ui. Provedor KYC: **Didit** (`https://verification.didit.me/v3`). Node.js 24, pnpm.

**Pré-requisito de plano:** Plano 1 (`2026-06-13-ultrapay-foundation.md`) concluído (schema base, `users.kycStatus`, `webhookEventos`, ledger, auth services, harness de teste).

**Setup externo obrigatório (manual, antes de codar as rotas):**
1. Criar conta/organização em `https://business.didit.me`.
2. Criar um **Workflow** de KYC (template: identity verification com documento + face/liveness). Copiar o `workflow_id`.
3. Em *API & Webhooks*: gerar `API_KEY`; configurar um **Webhook destination** apontando para `https://SEU_DOMINIO/api/webhooks/didit` e copiar o **Webhook Secret**.
4. Preencher `.env.local` (gitignored):
```
DIDIT_BASE_URL=https://verification.didit.me/v3
DIDIT_API_KEY=...
DIDIT_WORKFLOW_ID=...
DIDIT_WEBHOOK_SECRET=...
APP_URL=http://localhost:3000
SESSION_SECRET=<32+ chars aleatórios>
```
Para testes, `.env.test` só precisa de `DATABASE_URL_TEST` (a Didit é mockada nos testes; assinatura usa um segredo fixo de teste).

---

## Mapa de arquivos

```
src/
  lib/
    didit/
      client.ts          # createSession(), verifyWebhookSignature(), tipos
      client.test.ts
      status.ts          # mapDiditStatus(): status Didit -> kycStatus
      status.test.ts
    session.ts           # iron-session: getSession/setUser/clear (cookie httpOnly)
  db/schema/
    kyc.ts               # tabela kyc_sessions
    index.ts             # + export kyc
  services/
    kyc.ts               # startKyc(), processKycWebhook()
    kyc.test.ts
    gating.ts            # assertKycApproved()
    gating.test.ts
app/
  (auth)/
    cadastro/page.tsx    # form de cadastro
    entrar/page.tsx      # form de login
  onboarding/
    page.tsx             # "verifique sua identidade" -> botão inicia KYC
    retorno/page.tsx     # landing pós-redirect: tela "em análise" / resultado
  app/
    layout.tsx           # gating: se kyc != approved -> redirect /onboarding
  api/
    auth/
      cadastro/route.ts  # POST signup -> cria sessão de login
      entrar/route.ts    # POST login
      sair/route.ts      # POST logout
    kyc/
      start/route.ts     # POST -> cria sessão Didit, retorna { url }
      status/route.ts    # GET -> status de KYC do usuário logado (polling do "em análise")
    webhooks/
      didit/route.ts     # POST receiver do webhook (verifica assinatura, idempotente)
migrations/              # nova migration aditiva (kyc_sessions)
```

---

## Task 1: Schema `kyc_sessions` + migration aditiva

**Files:**
- Create: `src/db/schema/kyc.ts`
- Modify: `src/db/schema/index.ts`

- [ ] **Step 1: Implementar schema**

`src/db/schema/kyc.ts`:
```ts
import { pgTable, uuid, text, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const kycSessions = pgTable('kyc_sessions', {
  // 1 sessão "ativa" por usuário (último estado). Histórico fica no audit_log/decision.
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  diditSessionId: text('didit_session_id').notNull(),
  diditStatus: text('didit_status').notNull(),         // status cru da Didit
  decisionSummary: jsonb('decision_summary'),          // resumo do decision (sem documento)
  url: text('url'),                                    // URL hospedada (para reabrir se pendente)
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type KycSession = typeof kycSessions.$inferSelect;
```

- [ ] **Step 2: Exportar no index**

Append em `src/db/schema/index.ts`:
```ts
export * from './kyc';
```

- [ ] **Step 3: Gerar migration aditiva**

Run: `pnpm db:generate`
Expected: nova migration `migrations/0001_*.sql` criando a tabela `kyc_sessions`.

- [ ] **Step 4: Commit**

```bash
git add src/db/schema/ migrations/
git commit -m "feat(db): kyc_sessions table for Didit verification tracking"
```

---

## Task 2: Mapeamento de status Didit → kycStatus

**Files:**
- Create: `src/lib/didit/status.ts`, `src/lib/didit/status.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/lib/didit/status.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { mapDiditStatus } from '@/src/lib/didit/status';

describe('mapDiditStatus', () => {
  it('maps approved', () => { expect(mapDiditStatus('Approved')).toBe('approved'); });
  it('maps rejection-like statuses', () => {
    expect(mapDiditStatus('Declined')).toBe('rejected');
    expect(mapDiditStatus('Expired')).toBe('rejected');
    expect(mapDiditStatus('Kyc Expired')).toBe('rejected');
  });
  it('maps in review', () => { expect(mapDiditStatus('In Review')).toBe('in_review'); });
  it('maps in-progress/transient to pending', () => {
    for (const s of ['Not Started','In Progress','Awaiting User','Resubmitted','Abandoned']) {
      expect(mapDiditStatus(s)).toBe('pending');
    }
  });
  it('unknown status falls back to pending', () => {
    expect(mapDiditStatus('Whatever')).toBe('pending');
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/lib/didit/status.test.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar**

`src/lib/didit/status.ts`:
```ts
export type KycStatus = 'pending' | 'in_review' | 'approved' | 'rejected';

/** Traduz status cru da Didit para o enum interno users.kycStatus. */
export function mapDiditStatus(diditStatus: string): KycStatus {
  switch (diditStatus) {
    case 'Approved': return 'approved';
    case 'Declined':
    case 'Expired':
    case 'Kyc Expired': return 'rejected';
    case 'In Review': return 'in_review';
    default: return 'pending'; // Not Started, In Progress, Awaiting User, Resubmitted, Abandoned, desconhecido
  }
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/lib/didit/status.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/didit/status.ts src/lib/didit/status.test.ts
git commit -m "feat(didit): status mapping to internal kyc status"
```

---

## Task 3: Verificação de assinatura de webhook (HMAC-SHA256)

**Files:**
- Create: `src/lib/didit/client.ts`, `src/lib/didit/client.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/lib/didit/client.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyWebhookSignature } from '@/src/lib/didit/client';

const SECRET = 'test-webhook-secret';
function sign(body: string) {
  return createHmac('sha256', SECRET).update(body, 'utf8').digest('hex');
}

describe('verifyWebhookSignature', () => {
  const now = Math.floor(Date.now() / 1000);

  it('accepts a valid signature within the timestamp window', () => {
    const body = JSON.stringify({ event_id: 'e1', status: 'Approved' });
    const ok = verifyWebhookSignature({ rawBody: body, signature: sign(body), timestamp: now, secret: SECRET });
    expect(ok).toBe(true);
  });

  it('rejects a tampered body', () => {
    const body = JSON.stringify({ event_id: 'e1', status: 'Approved' });
    const sig = sign(body);
    const ok = verifyWebhookSignature({ rawBody: body + 'x', signature: sig, timestamp: now, secret: SECRET });
    expect(ok).toBe(false);
  });

  it('rejects a stale timestamp (> 300s)', () => {
    const body = JSON.stringify({ event_id: 'e1' });
    const ok = verifyWebhookSignature({ rawBody: body, signature: sign(body), timestamp: now - 301, secret: SECRET });
    expect(ok).toBe(false);
  });

  it('rejects wrong secret', () => {
    const body = JSON.stringify({ event_id: 'e1' });
    const ok = verifyWebhookSignature({ rawBody: body, signature: sign(body), timestamp: now, secret: 'other' });
    expect(ok).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/lib/didit/client.test.ts`
Expected: FAIL — função não existe.

- [ ] **Step 3: Implementar verificação (e stub de tipos)**

`src/lib/didit/client.ts`:
```ts
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VerifyArgs {
  rawBody: string;       // corpo BRUTO da requisição (bytes exatos como recebidos)
  signature: string;     // header X-Signature (hex)
  timestamp: number;     // header X-Timestamp (unix seconds)
  secret: string;        // DIDIT_WEBHOOK_SECRET
  toleranceSeconds?: number;
}

/** Valida HMAC-SHA256 sobre o corpo bruto + janela de timestamp. Comparação constant-time. */
export function verifyWebhookSignature(args: VerifyArgs): boolean {
  const tolerance = args.toleranceSeconds ?? 300;
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(args.timestamp) || Math.abs(now - args.timestamp) > tolerance) return false;

  const expected = createHmac('sha256', args.secret).update(args.rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'hex');
  let b: Buffer;
  try { b = Buffer.from(args.signature, 'hex'); } catch { return false; }
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/lib/didit/client.test.ts`
Expected: PASS.

> Nota: usamos o header `X-Signature` (HMAC sobre os bytes brutos — documentado pela Didit). `X-Signature-V2` (JSON canônico ordenado) é um reforço opcional; o esquema de bytes brutos é determinístico e suficiente desde que a rota leia o corpo sem reserializar.

- [ ] **Step 5: Commit**

```bash
git add src/lib/didit/client.ts src/lib/didit/client.test.ts
git commit -m "feat(didit): HMAC-SHA256 webhook signature verification with timestamp window"
```

---

## Task 4: Cliente Didit — `createSession` (com fetch mockável)

**Files:**
- Modify: `src/lib/didit/client.ts`, `src/lib/didit/client.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append em `src/lib/didit/client.test.ts`:
```ts
import { createDiditClient } from '@/src/lib/didit/client';

describe('createDiditClient.createSession', () => {
  it('POSTs to /session/ with x-api-key and returns sessionId + url', async () => {
    const calls: any[] = [];
    const fakeFetch = async (url: string, init: any) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({
        session_id: 'sess-1', url: 'https://verify.didit.me/x', status: 'Not Started',
      }), { status: 201, headers: { 'content-type': 'application/json' } });
    };
    const client = createDiditClient({
      baseUrl: 'https://verification.didit.me/v3', apiKey: 'KEY', workflowId: 'WF', fetchImpl: fakeFetch as any,
    });
    const r = await client.createSession({ vendorData: 'user-1', callback: 'https://app/cb', email: 'a@b.com' });
    expect(r.sessionId).toBe('sess-1');
    expect(r.url).toBe('https://verify.didit.me/x');
    expect(r.status).toBe('Not Started');
    expect(calls[0].url).toBe('https://verification.didit.me/v3/session/');
    expect(calls[0].init.headers['x-api-key']).toBe('KEY');
    const body = JSON.parse(calls[0].init.body);
    expect(body.workflow_id).toBe('WF');
    expect(body.vendor_data).toBe('user-1');
  });

  it('throws on non-2xx response', async () => {
    const fakeFetch = async () => new Response('bad', { status: 400 });
    const client = createDiditClient({ baseUrl: 'https://x/v3', apiKey: 'K', workflowId: 'W', fetchImpl: fakeFetch as any });
    await expect(client.createSession({ vendorData: 'u', callback: 'c' })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/lib/didit/client.test.ts`
Expected: FAIL — `createDiditClient` não existe.

- [ ] **Step 3: Implementar o cliente**

Append em `src/lib/didit/client.ts`:
```ts
export interface CreateSessionInput {
  vendorData: string;            // nosso userId (idempotência da Didit)
  callback: string;              // URL de retorno do fluxo hospedado
  email?: string;
  language?: string;
  expectedDetails?: Record<string, unknown>;
}
export interface CreateSessionResult { sessionId: string; url: string; status: string; }

export interface DiditClient {
  createSession(input: CreateSessionInput): Promise<CreateSessionResult>;
}

export interface DiditClientConfig {
  baseUrl: string; apiKey: string; workflowId: string;
  fetchImpl?: typeof fetch;
}

export function createDiditClient(cfg: DiditClientConfig): DiditClient {
  const doFetch = cfg.fetchImpl ?? fetch;
  return {
    async createSession(input) {
      const res = await doFetch(`${cfg.baseUrl}/session/`, {
        method: 'POST',
        headers: { 'x-api-key': cfg.apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          workflow_id: cfg.workflowId,
          vendor_data: input.vendorData,
          callback: input.callback,
          language: input.language ?? 'pt',
          ...(input.email ? { contact_details: { email: input.email, send_notification_emails: true } } : {}),
          ...(input.expectedDetails ? { expected_details: input.expectedDetails } : {}),
        }),
      });
      if (!res.ok) throw new Error(`Didit create-session failed: ${res.status}`);
      const json = (await res.json()) as { session_id: string; url: string; status: string };
      return { sessionId: json.session_id, url: json.url, status: json.status };
    },
  };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/lib/didit/client.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/didit/client.ts src/lib/didit/client.test.ts
git commit -m "feat(didit): createSession client with injectable fetch"
```

---

## Task 5: Serviço KYC — `startKyc`

**Files:**
- Create: `src/services/kyc.ts`, `src/services/kyc.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/services/kyc.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { startKyc } from '@/src/services/kyc';
import { kycSessions, users } from '@/src/db/schema';
import { eq } from 'drizzle-orm';

const fakeDidit = {
  async createSession() {
    return { sessionId: 'sess-xyz', url: 'https://verify.didit.me/abc', status: 'Not Started' };
  },
};

describe('startKyc', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creates a didit session, persists kyc_session and returns the hosted url', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    const r = await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://localhost:3000' });
    expect(r.url).toBe('https://verify.didit.me/abc');
    const [row] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(row.diditSessionId).toBe('sess-xyz');
    expect(row.diditStatus).toBe('Not Started');
  });

  it('upserts on retry (one row per user)', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://localhost:3000' });
    await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://localhost:3000' });
    const rows = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(rows).toHaveLength(1);
  });

  it('is a no-op returning null url if user already approved', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    const r = await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://localhost:3000' });
    expect(r.alreadyApproved).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/kyc.test.ts`
Expected: FAIL — `startKyc` não existe.

- [ ] **Step 3: Implementar `startKyc`**

`src/services/kyc.ts`:
```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import type { DiditClient } from '@/src/lib/didit/client';
import { kycSessions, users } from '@/src/db/schema';

export interface StartKycInput { userId: string; email?: string; appUrl: string; }
export interface StartKycResult { url: string | null; alreadyApproved?: boolean; }

export async function startKyc(db: DB, didit: DiditClient, input: StartKycInput): Promise<StartKycResult> {
  const [u] = await db.select().from(users).where(eq(users.id, input.userId));
  if (!u) throw new Error('user not found');
  if (u.kycStatus === 'approved') return { url: null, alreadyApproved: true };

  const session = await didit.createSession({
    vendorData: input.userId,
    callback: `${input.appUrl}/onboarding/retorno`,
    email: input.email,
  });

  await db.insert(kycSessions)
    .values({ userId: input.userId, diditSessionId: session.sessionId, diditStatus: session.status, url: session.url, updatedAt: new Date() })
    .onConflictDoUpdate({ target: kycSessions.userId, set: { diditSessionId: session.sessionId, diditStatus: session.status, url: session.url, updatedAt: new Date() } });

  // status interno passa a 'pending' (em verificação) se ainda não estava resolvido
  if (u.kycStatus !== 'in_review') {
    await db.update(users).set({ kycStatus: 'pending' }).where(eq(users.id, input.userId));
  }
  return { url: session.url };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/kyc.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/kyc.ts src/services/kyc.test.ts
git commit -m "feat(kyc): startKyc creates Didit session and upserts kyc_session"
```

---

## Task 6: Serviço KYC — `processKycWebhook` (idempotente)

**Files:**
- Modify: `src/services/kyc.ts`, `src/services/kyc.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append em `src/services/kyc.test.ts`:
```ts
import { processKycWebhook } from '@/src/services/kyc';

describe('processKycWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('approves the user and updates kyc_session', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://x' });
    await processKycWebhook(testDb, {
      eventId: 'evt-1', vendorData: user.id, status: 'Approved',
      sessionId: 'sess-xyz', decision: { ok: true },
    });
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.kycStatus).toBe('approved');
    const [row] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(row.diditStatus).toBe('Approved');
    expect(row.decisionSummary).toEqual({ ok: true });
  });

  it('maps Declined to rejected', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://x' });
    await processKycWebhook(testDb, { eventId: 'evt-2', vendorData: user.id, status: 'Declined', sessionId: 'sess-xyz' });
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.kycStatus).toBe('rejected');
  });

  it('dedupes repeated event_id (idempotent)', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit as any, { userId: user.id, email: 'a@b.com', appUrl: 'http://x' });
    const ev = { eventId: 'evt-dup', vendorData: user.id, status: 'Approved', sessionId: 'sess-xyz' } as const;
    const a = await processKycWebhook(testDb, ev);
    const b = await processKycWebhook(testDb, ev);
    expect(a.processed).toBe(true);
    expect(b.processed).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/kyc.test.ts`
Expected: FAIL — `processKycWebhook` não existe.

- [ ] **Step 3: Implementar `processKycWebhook`**

Append em `src/services/kyc.ts`:
```ts
import { webhookEventos } from '@/src/db/schema';
import { mapDiditStatus } from '@/src/lib/didit/status';

export interface KycWebhookEvent {
  eventId: string; vendorData: string; status: string; sessionId: string;
  decision?: unknown;
}

/** Processa um evento de status da Didit. Idempotente via dedupe de event_id. */
export async function processKycWebhook(db: DB, ev: KycWebhookEvent): Promise<{ processed: boolean }> {
  // dedupe global de eventos de provider (tabela já existe do Plano 1)
  const dedupe = await db.insert(webhookEventos)
    .values({ providerEventId: `didit:${ev.eventId}` })
    .onConflictDoNothing({ target: webhookEventos.providerEventId })
    .returning();
  if (dedupe.length === 0) return { processed: false };

  const internal = mapDiditStatus(ev.status);
  await db.transaction(async (tx) => {
    await tx.update(kycSessions)
      .set({ diditStatus: ev.status, decisionSummary: ev.decision ?? null, updatedAt: new Date() })
      .where(eq(kycSessions.userId, ev.vendorData));
    await tx.update(users).set({ kycStatus: internal }).where(eq(users.id, ev.vendorData));
  });
  return { processed: true };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/kyc.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/kyc.ts src/services/kyc.test.ts
git commit -m "feat(kyc): idempotent webhook processing mapping Didit status to user kyc"
```

---

## Task 7: Gating — `assertKycApproved`

**Files:**
- Create: `src/services/gating.ts`, `src/services/gating.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/services/gating.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { assertKycApproved } from '@/src/services/gating';
import { NotVerifiedError } from '@/src/lib/errors';

describe('assertKycApproved', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('passes for approved users', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    await expect(assertKycApproved(testDb, user.id)).resolves.toBeUndefined();
  });
  it('throws NotVerifiedError for non-approved users', async () => {
    for (const s of ['pending','in_review','rejected'] as const) {
      const { user } = await createUser({ kycStatus: s });
      await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
    }
  });
});
```

> Nota: `createUser` (Plano 1) só aceitava `'pending' | 'approved'` no override. Antes de rodar, ampliar o tipo de `kycStatus` em `src/test/factories.ts` para `'pending' | 'in_review' | 'approved' | 'rejected'` (Step 3).

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/gating.test.ts`
Expected: FAIL — `assertKycApproved` não existe (e/ou tipo do factory).

- [ ] **Step 3: Ampliar o factory e implementar o gating**

Editar `src/test/factories.ts` — trocar a assinatura do override:
```ts
export async function createUser(overrides: Partial<{ kycStatus: 'pending' | 'in_review' | 'approved' | 'rejected'; status: 'active' | 'suspended'; saldo: number; dailyLimit: number }> = {}) {
```

`src/services/gating.ts`:
```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { NotVerifiedError } from '@/src/lib/errors';

/** Barreira server-side: lança NotVerifiedError se a conta não está com KYC aprovado.
 *  DEVE ser chamada em TODO endpoint de cash-in/cash-out (Planos 3/4). */
export async function assertKycApproved(db: DB, userId: string): Promise<void> {
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  if (!u || u.k !== 'approved') throw new NotVerifiedError();
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/gating.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/gating.ts src/services/gating.test.ts src/test/factories.ts
git commit -m "feat(gating): assertKycApproved server-side barrier for transactions"
```

---

## Task 8: Sessão de usuário (cookie httpOnly assinado)

**Files:**
- Create: `src/lib/session.ts`
- Modify: `package.json`

- [ ] **Step 1: Instalar iron-session**

Run: `pnpm add iron-session`

- [ ] **Step 2: Implementar helper de sessão**

`src/lib/session.ts`:
```ts
import { getIronSession, type SessionOptions } from 'iron-session';
import { cookies } from 'next/headers';

export interface SessionData { userId?: string; }

const options: SessionOptions = {
  password: process.env.SESSION_SECRET!,
  cookieName: 'ultrapay_session',
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8, // 8h
  },
};

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), options);
}

export async function requireUserId(): Promise<string> {
  const s = await getSession();
  if (!s.userId) throw new Error('UNAUTHENTICATED');
  return s.userId;
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/session.ts package.json pnpm-lock.yaml
git commit -m "feat(session): iron-session httpOnly cookie helper"
```

---

## Task 9: Rotas de auth (cadastro / entrar / sair)

**Files:**
- Create: `app/api/auth/cadastro/route.ts`, `app/api/auth/entrar/route.ts`, `app/api/auth/sair/route.ts`

- [ ] **Step 1: Rota de cadastro**

`app/api/auth/cadastro/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { signup } from '@/src/services/auth';
import { getSession } from '@/src/lib/session';
import { DomainError, ConflictError } from '@/src/lib/errors';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const user = await signup(db, body); // valida email/cpf/senha internamente
    const session = await getSession();
    session.userId = user.id;
    await session.save();
    return NextResponse.json({ ok: true, kycStatus: user.kycStatus });
  } catch (e) {
    if (e instanceof ConflictError) return NextResponse.json({ error: e.message }, { status: 409 });
    if (e instanceof DomainError) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: 'erro ao cadastrar' }, { status: 400 });
  }
}
```

- [ ] **Step 2: Rota de login**

`app/api/auth/entrar/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { login } from '@/src/services/auth';
import { getSession } from '@/src/lib/session';

export async function POST(req: Request) {
  const { email, password } = await req.json();
  const user = await login(db, String(email ?? ''), String(password ?? ''));
  if (!user) return NextResponse.json({ error: 'credenciais inválidas' }, { status: 401 });
  const session = await getSession();
  session.userId = user.id;
  await session.save();
  return NextResponse.json({ ok: true, kycStatus: user.kycStatus });
}
```

- [ ] **Step 3: Rota de logout**

`app/api/auth/sair/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { getSession } from '@/src/lib/session';

export async function POST() {
  const session = await getSession();
  session.destroy();
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Verificação manual (sem unit test de rota neste plano)**

Run: `pnpm dev` e em outro terminal:
```bash
curl -i -X POST localhost:3000/api/auth/cadastro -H 'content-type: application/json' \
  -d '{"email":"a@b.com","cpf":"529.982.247-25","password":"Forte!123"}'
```
Expected: `200` com `Set-Cookie: ultrapay_session=...` e `{"ok":true,"kycStatus":"pending"}`.

- [ ] **Step 5: Commit**

```bash
git add app/api/auth/
git commit -m "feat(api): auth routes (cadastro, entrar, sair) with session cookie"
```

---

## Task 10: Rota `POST /api/kyc/start`

**Files:**
- Create: `app/api/kyc/start/route.ts`, `src/lib/didit/instance.ts`

- [ ] **Step 1: Instância singleton do cliente Didit**

`src/lib/didit/instance.ts`:
```ts
import { createDiditClient } from './client';

export const didit = createDiditClient({
  baseUrl: process.env.DIDIT_BASE_URL!,
  apiKey: process.env.DIDIT_API_KEY!,
  workflowId: process.env.DIDIT_WORKFLOW_ID!,
});
```

- [ ] **Step 2: Rota de start**

`app/api/kyc/start/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { eq } from 'drizzle-orm';
import { users } from '@/src/db/schema';
import { startKyc } from '@/src/services/kyc';
import { didit } from '@/src/lib/didit/instance';
import { requireUserId } from '@/src/lib/session';

export async function POST() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const [u] = await db.select().from(users).where(eq(users.id, userId));
  const r = await startKyc(db, didit, { userId, email: u?.email, appUrl: process.env.APP_URL! });
  if (r.alreadyApproved) return NextResponse.json({ alreadyApproved: true });
  return NextResponse.json({ url: r.url });
}
```

- [ ] **Step 3: Verificação manual**

Após cadastro (cookie setado), chamar `POST /api/kyc/start` com o cookie → espera `{ url: "https://verify.didit.me/..." }`.

- [ ] **Step 4: Commit**

```bash
git add app/api/kyc/start/route.ts src/lib/didit/instance.ts
git commit -m "feat(api): kyc/start creates Didit session for the logged-in user"
```

---

## Task 11: Rota `POST /api/webhooks/didit` (recebe e processa)

**Files:**
- Create: `app/api/webhooks/didit/route.ts`

- [ ] **Step 1: Implementar o receiver**

`app/api/webhooks/didit/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { verifyWebhookSignature } from '@/src/lib/didit/client';
import { processKycWebhook } from '@/src/services/kyc';

export async function POST(req: Request) {
  const raw = await req.text(); // corpo BRUTO — não usar req.json() antes de verificar
  const signature = req.headers.get('x-signature') ?? '';
  const timestamp = Number(req.headers.get('x-timestamp') ?? '0');

  const valid = verifyWebhookSignature({
    rawBody: raw, signature, timestamp, secret: process.env.DIDIT_WEBHOOK_SECRET!,
  });
  if (!valid) return NextResponse.json({ error: 'assinatura inválida' }, { status: 401 });

  let payload: any;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }); }

  // só tratamos eventos de sessão KYC
  if (payload?.webhook_type === 'status.updated' && payload?.session_kind !== 'business') {
    await processKycWebhook(db, {
      eventId: String(payload.event_id),
      vendorData: String(payload.vendor_data),
      status: String(payload.status),
      sessionId: String(payload.session_id),
      decision: summarizeDecision(payload.decision),
    });
  }
  return NextResponse.json({ ok: true }); // 200 sempre que autêntico (evita retries desnecessários)
}

/** Guarda só um resumo do decision (sem documento/PII sensível). */
function summarizeDecision(decision: any) {
  if (!decision || typeof decision !== 'object') return null;
  return {
    idVerified: Array.isArray(decision.id_verifications) ? decision.id_verifications.length > 0 : undefined,
    amlFlags: Array.isArray(decision.aml_screenings) ? decision.aml_screenings.length : undefined,
  };
}
```

- [ ] **Step 2: Verificação manual (assinatura local)**

Gerar um corpo e assinar com o secret de teste, depois `curl` com headers `x-signature` e `x-timestamp`. Esperar `200` com KYC atualizado; corpo adulterado → `401`.

- [ ] **Step 3: Commit**

```bash
git add app/api/webhooks/didit/route.ts
git commit -m "feat(api): didit webhook receiver with signature verification and idempotent processing"
```

---

## Task 12: Rota `GET /api/kyc/status` (polling do "em análise")

**Files:**
- Create: `app/api/kyc/status/route.ts`

- [ ] **Step 1: Implementar**

`app/api/kyc/status/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { eq } from 'drizzle-orm';
import { users } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  return NextResponse.json({ kycStatus: u?.k ?? 'pending' });
}
```

- [ ] **Step 2: Commit**

```bash
git add app/api/kyc/status/route.ts
git commit -m "feat(api): kyc/status endpoint for onboarding polling"
```

---

## Task 13: Telas de auth (cadastro / entrar)

**Files:**
- Create: `app/(auth)/cadastro/page.tsx`, `app/(auth)/entrar/page.tsx`

> Seguir DESIGN.md §11.3 (auth shell: card branco, `max-w-sm`, logo acima). Componentes shadcn: `Input`, `Label`, `Button`, `form`. Validação client é UX; backend é a verdade.

- [ ] **Step 1: Tela de cadastro**

`app/(auth)/cadastro/page.tsx`:
```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function CadastroPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', cpf: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true); setError(null);
    const res = await fetch('/api/auth/cadastro', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form),
    });
    setPending(false);
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro'); return; }
    router.push('/onboarding');
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-bold text-primary">UltraPay</h1>
        <p className="text-sm text-muted-foreground">Crie sua conta</p>
        <div className="space-y-1.5"><Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" required
                 value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="cpf">CPF</Label>
          <Input id="cpf" inputMode="numeric" required
                 value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="password">Senha</Label>
          <Input id="password" type="password" autoComplete="new-password" required minLength={8}
                 value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full">{pending ? 'Criando…' : 'Criar conta'}</Button>
        <p className="text-center text-sm text-muted-foreground">Já tem conta? <a className="text-primary" href="/entrar">Entrar</a></p>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: Tela de login**

`app/(auth)/entrar/page.tsx` — análoga, chamando `/api/auth/entrar`, com campos email/senha, `autoComplete="current-password"`, e ao sucesso: `router.push('/app')` (o gating do `/app` redireciona pra `/onboarding` se KYC não aprovado).
```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function EntrarPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setPending(true); setError(null);
    const res = await fetch('/api/auth/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
    setPending(false);
    if (!res.ok) { setError('Credenciais inválidas'); return; }
    router.push('/app');
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-bold text-primary">UltraPay</h1>
        <p className="text-sm text-muted-foreground">Entrar</p>
        <div className="space-y-1.5"><Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="password">Senha</Label>
          <Input id="password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full">{pending ? 'Entrando…' : 'Entrar'}</Button>
        <p className="text-center text-sm text-muted-foreground">Não tem conta? <a className="text-primary" href="/cadastro">Criar conta</a></p>
      </form>
    </main>
  );
}
```

- [ ] **Step 3: Verificar no navegador**

Run: `pnpm dev` → abrir `http://localhost:3000/cadastro`, criar conta, conferir redirect para `/onboarding`.

- [ ] **Step 4: Commit**

```bash
git add "app/(auth)/"
git commit -m "feat(ui): cadastro and entrar screens (auth shell)"
```

---

## Task 14: Tela de onboarding (inicia KYC e redireciona pra Didit)

**Files:**
- Create: `app/onboarding/page.tsx`

- [ ] **Step 1: Implementar**

`app/onboarding/page.tsx`:
```tsx
'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ShieldCheck } from 'lucide-react';

export default function OnboardingPage() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startKyc() {
    setPending(true); setError(null);
    const res = await fetch('/api/kyc/start', { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.url) { setPending(false); setError('Não foi possível iniciar a verificação.'); return; }
    window.location.href = j.url; // redireciona para a UI hospedada da Didit
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <ShieldCheck className="size-12 text-primary" />
      <h1 className="text-2xl font-bold">Verifique sua identidade</h1>
      <p className="text-muted-foreground">
        Para receber e enviar PIX, confirme sua identidade. Leva ~2 minutos: documento + selfie.
        O processo é seguro e feito pelo nosso parceiro de verificação.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button onClick={startKyc} disabled={pending} className="w-full" size="lg">
        {pending ? 'Abrindo…' : 'Iniciar verificação'}
      </Button>
    </main>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/onboarding/page.tsx
git commit -m "feat(ui): onboarding screen starts KYC and redirects to Didit"
```

---

## Task 15: Tela de retorno (status "em análise" com polling)

**Files:**
- Create: `app/onboarding/retorno/page.tsx`

- [ ] **Step 1: Implementar**

`app/onboarding/retorno/page.tsx`:
```tsx
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, CheckCircle2, XCircle } from 'lucide-react';

type Status = 'pending' | 'in_review' | 'approved' | 'rejected';

export default function RetornoPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('pending');

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const res = await fetch('/api/kyc/status');
      if (!alive) return;
      const j = await res.json().catch(() => ({}));
      const s: Status = j.kycStatus ?? 'pending';
      setStatus(s);
      if (s === 'approved') { router.push('/app'); return; }
      if (s !== 'rejected') setTimeout(tick, 4000); // polling enquanto pendente/em análise
    };
    tick();
    return () => { alive = false; };
  }, [router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
      {status === 'rejected' ? (
        <>
          <XCircle className="size-12 text-destructive" />
          <h1 className="text-2xl font-bold">Verificação não aprovada</h1>
          <p className="text-muted-foreground">Não conseguimos confirmar sua identidade. Você pode tentar novamente.</p>
          <a href="/onboarding" className="text-primary underline">Tentar de novo</a>
        </>
      ) : status === 'approved' ? (
        <><CheckCircle2 className="size-12 text-success" /><h1 className="text-2xl font-bold">Aprovado! Redirecionando…</h1></>
      ) : (
        <>
          <Clock className="size-12 text-warning" />
          <h1 className="text-2xl font-bold">Verificação em análise</h1>
          <p className="text-muted-foreground">Estamos confirmando seus dados. Isso costuma levar alguns instantes.</p>
        </>
      )}
    </main>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/onboarding/retorno/page.tsx
git commit -m "feat(ui): onboarding return screen with kyc status polling"
```

---

## Task 16: Gating de layout do app (`/app` exige KYC aprovado)

**Files:**
- Create: `app/app/layout.tsx`

- [ ] **Step 1: Implementar gating server-side no layout**

`app/app/layout.tsx`:
```tsx
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { getSession } from '@/src/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session.userId) redirect('/entrar');

  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, session.userId));
  if (!u) redirect('/entrar');
  if (u.k !== 'approved') redirect('/onboarding');

  return <>{children}</>;
}
```

- [ ] **Step 2: Placeholder de dashboard para validar o gating**

`app/app/page.tsx`:
```tsx
export default function AppHome() {
  return <main className="p-6"><h1 className="text-2xl font-bold">Início</h1><p className="text-muted-foreground">Dashboard (Plano 3+).</p></main>;
}
```

- [ ] **Step 3: Verificar fluxo completo no navegador**

Cadastrar → `/onboarding` → iniciar KYC (sandbox Didit) → completar → webhook aprova → `/onboarding/retorno` redireciona para `/app`. Tentar acessar `/app` sem KYC → redireciona para `/onboarding`.

- [ ] **Step 4: Commit**

```bash
git add app/app/layout.tsx app/app/page.tsx
git commit -m "feat(app): server-side KYC gating on /app layout"
```

---

## Task 17: Suíte + verificação de marco

- [ ] **Step 1: Rodar tudo**

Run: `pnpm test`
Expected: PASS — domínio/serviços do Plano 1 + `status`, `client`, `kyc`, `gating` deste plano.

- [ ] **Step 2: Cobertura**

Run: `pnpm test:cov`
Expected: `src/lib/didit/**` e `src/services/kyc.ts`, `gating.ts` ≥ 90% linhas.

- [ ] **Step 3: Tag**

```bash
git tag -a v0.2.0-onboarding-kyc -m "Plano 2: onboarding + KYC via Didit"
```

---

## Self-Review (cobertura)

| Requisito | Task | Status |
|---|---|---|
| KYC completo (doc + selfie + liveness) terceirizado | Didit hosted (2–4, 14) | ✓ |
| Criar sessão server-side + redirect | 4, 10, 14 | ✓ |
| Webhook autenticado (HMAC + timestamp) | 3, 11 | ✓ |
| Idempotência de webhook (event_id) | 6 | ✓ |
| Mapeamento de status Didit → interno | 2 | ✓ |
| Documentos NÃO armazenados por nós (só resumo) | 6, 11 (`summarizeDecision`) | ✓ |
| Gating server-side de transações | 7 (helper), 16 (layout) | ✓ |
| Estado "em análise" + resultado | 15 | ✓ |
| Sessão httpOnly segura | 8, 9 | ✓ |
| Reenvio em recusa | 15 (link "tentar de novo") | ✓ |
| Free tier (500/mês) | modelo de 1 sessão por verificação | ✓ |

**Ajuste ao spec:** a abordagem Didit (hosted) **substitui** o wizard manual de upload da spec §12.1 (passos 4–5). Atualizar a spec para refletir: onboarding = coleta mínima (email/CPF/senha) → redirect Didit → webhook. (Edição de doc à parte; não bloqueia a implementação.)

**Dependências entre planos:** `assertKycApproved` (Task 7) é consumido pelos endpoints de Receber (Plano 3) e Enviar (Plano 4). `requireUserId`/sessão (Task 8) é base de todas as rotas autenticadas seguintes.

**Placeholder scan:** sem TBD/TODO; todo passo tem código real. **Type consistency:** `startKyc`, `processKycWebhook`, `assertKycApproved`, `verifyWebhookSignature`, `createDiditClient`, `mapDiditStatus`, `getSession`, `requireUserId` consistentes; `kyc_sessions` campos (`diditSessionId`, `diditStatus`, `decisionSummary`, `url`) usados igual em schema, serviço e testes.
```
