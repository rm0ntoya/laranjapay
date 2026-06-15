# Enviar (Cash-out PIX) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o fluxo completo de envio/saque PIX (cash-out) — autorização por chave de segurança (PIN 6 dígitos), cálculo de taxa "por cima", débito atômico sem overdraft, chamada à bspay (`makePayment`) com estorno automático em caso de recusa, e UI em `/app/enviar` + `/app/config/seguranca`.

**Architecture:** Toda a infraestrutura de ledger (`debitCashOut`, `reverseCashOut`, `completeCashOut`, `cashOut`, `aMax`) e de chave de segurança (`setSecurityKey`, `verifySecurityKey`) já existe e está testada (Plano 1 — foundation). Este plano adiciona uma camada de orquestração (`src/services/envio.ts`) que conecta essas peças com o `BspayClient` (já implementado real+mock no Plano 3), mais 3 rotas de API e 2 telas. Nenhuma migração de banco é necessária.

**Tech Stack:** Next.js App Router + TypeScript, Drizzle ORM, Postgres, Vitest, iron-session, Argon2id (`@node-rs/argon2`), Tailwind.

---

## Contexto para quem implementa (leia antes de começar)

- `src/services/ledger.ts` já exporta `debitCashOut`, `reverseCashOut`, `completeCashOut`, `getSaldo`, `creditCashIn`. **Não modifique este arquivo** — está testado e é a fonte da verdade para atomicidade de saldo.
- `src/domain/fee/fee-engine.ts` já exporta `cashOut(amountCents, schedule): {amountCents, feeCents, totalDebitCents}` e `aMax(balanceCents, schedule): number`.
- `src/domain/fee/fee-config.ts` exporta `DEFAULT_FEE_CONFIG.cashOut = {percentBps: 200, fixedCents: 50}`.
- `src/services/security-key.ts` já exporta `setSecurityKey(db, userId, key)` e `verifySecurityKey(db, userId, key): Promise<boolean>` (lança `SecurityKeyLockedError` se bloqueado, `DomainError('chave de segurança não configurada','KEY_NOT_SET')` se nunca configurada).
- `src/services/gating.ts` exporta `assertKycApproved(db, userId): Promise<void>` (lança `NotVerifiedError`).
- `src/lib/bspay/instance.ts` exporta `bspay: BspayClient` (seleciona real/mock por env var — já existe, não precisa tocar).
- `src/lib/bspay/types.ts`: `MakePaymentInput { amountCents, externalId, creditParty: {pixKey, pixKeyType, name} }`, `MakePaymentResult { bspayRef, status: 'accepted'|'rejected' }`.
- `src/lib/bspay/mock.ts`: `createMockBspay({rejectPayment?: boolean})` — `rejectPayment: true` faz `makePayment` retornar `status: 'rejected'`.
- Erros em `src/lib/errors.ts`: `DomainError`, `InsufficientFundsError`, `DailyLimitExceededError`, `NotVerifiedError`, `SecurityKeyError`, `SecurityKeyLockedError`.
- `src/lib/session.ts` exporta `requireUserId(): Promise<string>` (lança `Error('UNAUTHENTICATED')`).
- `src/test/factories.ts` exporta `createUser(overrides: {kycStatus?, status?, saldo?, dailyLimit?}) => Promise<{user, conta}>` — `kycStatus` default `'approved'`.
- `src/test/db.ts` exporta `testDb`, `ensureMigrated()`, `truncateAll()`.
- `src/domain/money.ts` exporta `formatBRL(cents)`, `parseBRLToCents(input)`.
- Padrão de mock de sessão em rotas (`app/api/cobrancas/route.test.ts`): `vi.mock('@/src/lib/session', () => ({ requireUserId: async () => { if (!sessionStore.userId) throw new Error('UNAUTHENTICATED'); return sessionStore.userId; } }))` com `const sessionStore = { userId: undefined as string | undefined }`.
- `vitest.config.ts` já inclui `app/**/*.test.ts` e `src/**/*.test.ts`.
- Componentes UI disponíveis: `@/components/ui/button` (`Button`, suporta `variant`, `size="lg"`), `@/components/ui/input` (`Input`), `@/components/ui/label` (`Label`). Classes de tema: `text-success`, `text-warning`, `text-destructive`, `text-muted-foreground`, `bg-card`.
- `app/app/layout.tsx` já bloqueia acesso a `/app/*` para não-autenticados e não-KYC-aprovados — páginas dentro de `app/app/` não precisam reverificar isso.

---

### Task 1: Serviço de orquestração `criarEnvio`

**Files:**
- Create: `src/services/envio.ts`
- Create: `src/services/envio.test.ts`

- [ ] **Step 1: Escrever os testes (falham até implementar)**

```typescript
// src/services/envio.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { setSecurityKey } from '@/src/services/security-key';
import { getSaldo } from '@/src/services/ledger';
import { transacoes } from '@/src/db/schema';
import { createMockBspay } from '@/src/lib/bspay/mock';
import type { BspayClient } from '@/src/lib/bspay/types';
import { criarEnvio } from './envio';
import {
  InsufficientFundsError, SecurityKeyError, NotVerifiedError, DomainError,
} from '@/src/lib/errors';

const RECIPIENT = { pixKey: 'maria@example.com', pixKeyType: 'email' as const, recipientName: 'Maria Teste' };

describe('criarEnvio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debits amount + fee and completes via bspay on accept', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    const result = await criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-1', ...RECIPIENT,
    });

    expect(result.feeCents).toBe(1050); // 2% + 50
    expect(result.totalDebitCents).toBe(51050);
    expect(result.status).toBe('completed');
    expect(result.bspayRef).toMatch(/^mock-pay-/);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transacaoId));
    expect(tx.estado).toBe('completed');
    expect(tx.direcao).toBe('cash_out');
  });

  it('reverses the debit and throws PAYMENT_REJECTED when bspay rejects', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay({ rejectPayment: true });

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-2', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' });

    expect(await getSaldo(testDb, user.id)).toBe(100000); // estornado

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('failed');
  });

  it('throws InsufficientFundsError without calling bspay or creating a transaction', async () => {
    const { user } = await createUser({ saldo: 1000 });
    await setSecurityKey(testDb, user.id, '246810');
    let calls = 0;
    const bspay: BspayClient = {
      ...createMockBspay(),
      async makePayment(input) { calls += 1; return createMockBspay().makePayment(input); },
    };

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-3', ...RECIPIENT,
    })).rejects.toBeInstanceOf(InsufficientFundsError);

    expect(calls).toBe(0);
    expect(await getSaldo(testDb, user.id)).toBe(1000);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(0);
  });

  it('throws SecurityKeyError on wrong key without debiting', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '000001',
      idempotencyKey: 'env-4', ...RECIPIENT,
    })).rejects.toBeInstanceOf(SecurityKeyError);

    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('propagates KEY_NOT_SET when the user never configured a security key', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-5', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'KEY_NOT_SET' });
  });

  it('throws NotVerifiedError when KYC is not approved', async () => {
    const { user } = await createUser({ saldo: 100000, kycStatus: 'pending' });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-6', ...RECIPIENT,
    })).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('rejects invalid amount / recipient', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 0, securityKey: '246810', idempotencyKey: 'env-7a', ...RECIPIENT,
    })).rejects.toBeInstanceOf(DomainError);

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 1000, securityKey: '246810', idempotencyKey: 'env-7b',
      pixKey: '', pixKeyType: 'email', recipientName: 'X',
    })).rejects.toBeInstanceOf(DomainError);
  });

  it('is idempotent: a repeated idempotencyKey does not call bspay again or double-debit', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    let calls = 0;
    const real = createMockBspay();
    const bspay: BspayClient = { ...real, async makePayment(input) { calls += 1; return real.makePayment(input); } };

    const args = { userId: user.id, amountCents: 50000, securityKey: '246810', idempotencyKey: 'env-8', ...RECIPIENT };
    const first = await criarEnvio(testDb, bspay, args);
    const second = await criarEnvio(testDb, bspay, args);

    expect(second.transacaoId).toBe(first.transacaoId);
    expect(second.status).toBe('completed');
    expect(calls).toBe(1);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });
});
```

- [ ] **Step 2: Rodar os testes e confirmar que falham**

Run: `corepack pnpm test src/services/envio.test.ts`
Expected: FAIL — `Cannot find module './envio'` (arquivo ainda não existe).

- [ ] **Step 3: Implementar `src/services/envio.ts`**

```typescript
import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import type { BspayClient } from '@/src/lib/bspay/types';
import { transacoes, type Transacao } from '@/src/db/schema';
import { assertKycApproved } from '@/src/services/gating';
import { verifySecurityKey } from '@/src/services/security-key';
import { cashOut } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';
import { debitCashOut, completeCashOut, reverseCashOut } from '@/src/services/ledger';
import { DomainError, SecurityKeyError } from '@/src/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export interface CriarEnvioInput {
  userId: string;
  amountCents: number;
  pixKey: string;
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  recipientName: string;
  securityKey: string;
  idempotencyKey: string;
}

export interface EnvioResult {
  transacaoId: string;
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
  status: Transacao['estado'];
  bspayRef?: string;
}

export async function criarEnvio(db: DB, bspay: BspayClient, input: CriarEnvioInput): Promise<EnvioResult> {
  await assertKycApproved(db, input.userId);

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor do envio deve ser positivo', 'INVALID_AMOUNT');
  }
  if (!input.pixKey.trim() || !input.recipientName.trim() || !PIX_KEY_TYPES.has(input.pixKeyType)) {
    throw new DomainError('destinatário inválido', 'INVALID_RECIPIENT');
  }

  const ok = await verifySecurityKey(db, input.userId, input.securityKey);
  if (!ok) throw new SecurityKeyError();

  const { feeCents, totalDebitCents } = cashOut(input.amountCents, DEFAULT_FEE_CONFIG.cashOut);

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoBspayCents: 0,
    contraparte: input.recipientName,
  });

  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return {
      transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents,
      status: tx.estado, bspayRef: tx.bspayRef ?? undefined,
    };
  }

  const payment = await bspay.makePayment({
    amountCents: input.amountCents,
    externalId: transacaoId,
    creditParty: { pixKey: input.pixKey, pixKeyType: input.pixKeyType, name: input.recipientName },
  });

  if (payment.status === 'accepted') {
    await completeCashOut(db, transacaoId, payment.bspayRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: 'completed', bspayRef: payment.bspayRef };
  }

  await reverseCashOut(db, transacaoId);
  throw new DomainError('pagamento recusado pela bspay — valor devolvido ao saldo', 'PAYMENT_REJECTED');
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `corepack pnpm test src/services/envio.test.ts`
Expected: PASS (8/8).

- [ ] **Step 5: `tsc --noEmit` limpo**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add src/services/envio.ts src/services/envio.test.ts
git commit -m "feat(envio): orquestra cash-out (chave de segurança, débito atômico, bspay, estorno)"
```

---

### Task 2: `GET /api/conta` — saldo, limite diário e valor máximo de envio

**Files:**
- Create: `app/api/conta/route.ts`
- Create: `app/api/conta/route.test.ts`

- [ ] **Step 1: Escrever o teste**

```typescript
// app/api/conta/route.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { GET } from './route';

describe('GET /api/conta', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns saldo, limite diário e valor máximo de envio (aMax)', async () => {
    const { user } = await createUser({ saldo: 100000, dailyLimit: 500000 });
    sessionStore.userId = user.id;

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.saldoDisponivelCents).toBe(100000);
    expect(body.dailyLimitCents).toBe(500000);
    // aMax: maior A tal que A + fee(A) <= 100000, fee = 2% + 50
    expect(body.aMaxCents).toBe(97990);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `corepack pnpm test app/api/conta/route.test.ts`
Expected: FAIL — módulo `./route` não encontrado.

- [ ] **Step 3: Implementar `app/api/conta/route.ts`**

```typescript
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { contas } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';
import { aMax } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const [conta] = await db.select().from(contas).where(eq(contas.userId, userId));
  const saldo = conta?.saldoDisponivelCents ?? 0;

  return NextResponse.json({
    saldoDisponivelCents: saldo,
    dailyLimitCents: conta?.dailyLimitCents ?? 0,
    aMaxCents: aMax(saldo, DEFAULT_FEE_CONFIG.cashOut),
  });
}
```

- [ ] **Step 4: Rodar e confirmar sucesso**

Run: `corepack pnpm test app/api/conta/route.test.ts`
Expected: PASS (2/2).

- [ ] **Step 5: Commit**

```bash
git add app/api/conta/route.ts app/api/conta/route.test.ts
git commit -m "feat(api): GET /api/conta retorna saldo, limite diário e valor máximo de envio"
```

---

### Task 3: `POST /api/seguranca/chave` — definir/alterar chave de segurança

**Files:**
- Create: `app/api/seguranca/chave/route.ts`
- Create: `app/api/seguranca/chave/route.test.ts`

Contexto: a spec (§11.3) exige a **senha de login atual** para criar/alterar a chave de segurança. `login(db, email, password)` (em `src/services/auth.ts`) valida credenciais e retorna o `User` ou `null`. Para validar apenas a senha do usuário já autenticado (sem expor `login` por email), valide direto com `verifyPassword(user.passwordHash, password)` após buscar o usuário por `userId`.

- [ ] **Step 1: Escrever o teste**

```typescript
// app/api/seguranca/chave/route.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { hashPassword } from '@/src/services/auth';
import { verifySecurityKey } from '@/src/services/security-key';
import { POST } from './route';

describe('POST /api/seguranca/chave', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function req(body: unknown) {
    return new Request('http://localhost/api/seguranca/chave', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  it('returns 401 when not authenticated', async () => {
    const res = await POST(req({ password: 'x', key: '246810' }));
    expect(res.status).toBe(401);
  });

  it('sets the security key when the password matches', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('correcthorsebattery') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ password: 'correcthorsebattery', key: '246810' }));
    expect(res.status).toBe(200);
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('returns 401 when the password is wrong', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('correcthorsebattery') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ password: 'wrong', key: '246810' }));
    expect(res.status).toBe(401);
  });

  it('returns 400 for an invalid key (not 6 digits / trivial)', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('correcthorsebattery') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ password: 'correcthorsebattery', key: '123456' }));
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `corepack pnpm test app/api/seguranca/chave/route.test.ts`
Expected: FAIL — módulo `./route` não encontrado.

- [ ] **Step 3: Implementar `app/api/seguranca/chave/route.ts`**

```typescript
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';
import { verifyPassword } from '@/src/services/auth';
import { setSecurityKey } from '@/src/services/security-key';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const password = typeof payload?.password === 'string' ? payload.password : '';
  const key = typeof payload?.key === 'string' ? payload.key : '';

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    return NextResponse.json({ error: 'senha incorreta' }, { status: 401 });
  }

  try {
    await setSecurityKey(db, userId, key);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Rodar e confirmar sucesso**

Run: `corepack pnpm test app/api/seguranca/chave/route.test.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add app/api/seguranca/chave/route.ts app/api/seguranca/chave/route.test.ts
git commit -m "feat(api): POST /api/seguranca/chave define a chave de segurança (PIN 6 dígitos)"
```

---

### Task 4: `POST /api/enviar` — executar envio PIX

**Files:**
- Create: `app/api/enviar/route.ts`
- Create: `app/api/enviar/route.test.ts`

Mapeamento de erros → status HTTP:
- não autenticado → `401`
- `NotVerifiedError` → `403`
- `SecurityKeyError` (chave errada) → `401`
- `SecurityKeyLockedError` → `423` (Locked)
- `InsufficientFundsError`, `DailyLimitExceededError`, outros `DomainError` (inclui `INVALID_AMOUNT`, `INVALID_RECIPIENT`, `KEY_NOT_SET`, `PAYMENT_REJECTED`) → `422`
- validação de payload (campos ausentes/tipo errado) → `400`

- [ ] **Step 1: Escrever o teste**

```typescript
// app/api/enviar/route.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/bspay/instance', () => ({
  bspay: {
    async createQrCode() { throw new Error('not used in this test'); },
    async makePayment(input: { amountCents: number; externalId: string }) {
      return { bspayRef: `mock-pay-${input.externalId}`, status: 'accepted' as const };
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

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { setSecurityKey } from '@/src/services/security-key';
import { POST } from './route';

const BODY = { pixKey: 'maria@example.com', pixKeyType: 'email', recipientName: 'Maria Teste' };

function req(body: unknown) {
  return new Request('http://localhost/api/enviar', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

describe('POST /api/enviar', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await POST(req({ amountCents: 1000, securityKey: '246810', idempotencyKey: 'a', ...BODY }));
    expect(res.status).toBe(401);
  });

  it('completes a transfer and returns 201', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '246810', idempotencyKey: 'tx-1', ...BODY }));
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.status).toBe('completed');
    expect(j.feeCents).toBe(1050);
    expect(j.totalDebitCents).toBe(51050);
    expect(j.bspayRef).toMatch(/^mock-pay-/);
  });

  it('returns 422 for insufficient funds', async () => {
    const { user } = await createUser({ saldo: 1000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '246810', idempotencyKey: 'tx-2', ...BODY }));
    expect(res.status).toBe(422);
  });

  it('returns 401 for wrong security key', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '000001', idempotencyKey: 'tx-3', ...BODY }));
    expect(res.status).toBe(401);
  });

  it('returns 400 for a malformed payload', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 'not-a-number', securityKey: '246810', idempotencyKey: 'tx-4', ...BODY }));
    expect(res.status).toBe(400);
  });

  it('returns 422 when the security key is not yet configured', async () => {
    const { user } = await createUser({ saldo: 100000 });
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '246810', idempotencyKey: 'tx-5', ...BODY }));
    expect(res.status).toBe(422);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `corepack pnpm test app/api/enviar/route.test.ts`
Expected: FAIL — módulo `./route` não encontrado.

- [ ] **Step 3: Implementar `app/api/enviar/route.ts`**

```typescript
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { bspay } from '@/src/lib/bspay/instance';
import { requireUserId } from '@/src/lib/session';
import { criarEnvio } from '@/src/services/envio';
import {
  DomainError, NotVerifiedError, SecurityKeyError, SecurityKeyLockedError,
} from '@/src/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const amountCents = Number(payload?.amountCents);
  const pixKey = payload?.pixKey;
  const pixKeyType = payload?.pixKeyType;
  const recipientName = payload?.recipientName;
  const securityKey = payload?.securityKey;
  const idempotencyKey = payload?.idempotencyKey;

  if (
    !Number.isInteger(amountCents) || amountCents <= 0
    || typeof pixKey !== 'string'
    || typeof pixKeyType !== 'string' || !PIX_KEY_TYPES.has(pixKeyType)
    || typeof recipientName !== 'string'
    || typeof securityKey !== 'string'
    || typeof idempotencyKey !== 'string' || !idempotencyKey
  ) {
    return NextResponse.json({ error: 'payload inválido' }, { status: 400 });
  }

  try {
    const result = await criarEnvio(db, bspay, {
      userId, amountCents,
      pixKey, pixKeyType: pixKeyType as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random',
      recipientName, securityKey, idempotencyKey,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof SecurityKeyLockedError) return NextResponse.json({ error: err.message, code: err.code }, { status: 423 });
    if (err instanceof SecurityKeyError) return NextResponse.json({ error: err.message, code: err.code }, { status: 401 });
    if (err instanceof NotVerifiedError) return NextResponse.json({ error: err.message, code: err.code }, { status: 403 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 422 });
    throw err;
  }
}
```

- [ ] **Step 4: Rodar e confirmar sucesso**

Run: `corepack pnpm test app/api/enviar/route.test.ts`
Expected: PASS (6/6).

- [ ] **Step 5: `tsc --noEmit` limpo**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add app/api/enviar/route.ts app/api/enviar/route.test.ts
git commit -m "feat(api): POST /api/enviar executa cash-out PIX com chave de segurança"
```

---

### Task 5: UI — definir chave de segurança (`/app/config/seguranca`)

**Files:**
- Create: `app/app/config/seguranca/page.tsx`

Pré-requisito do fluxo de envio: o usuário precisa ter uma chave de segurança configurada antes de enviar. Tela simples: senha atual + nova chave (6 dígitos, confirmação).

- [ ] **Step 1: Implementar `app/app/config/seguranca/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SegurancaPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [key, setKey] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!/^\d{6}$/.test(key)) { setError('A chave deve ter exatamente 6 dígitos.'); return; }
    if (key !== confirm) { setError('As chaves não coincidem.'); return; }

    setPending(true);
    const res = await fetch('/api/seguranca/chave', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password, key }),
    });
    setPending(false);

    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro ao definir chave'); return; }
    setSuccess(true);
    setPassword(''); setKey(''); setConfirm('');
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Chave de segurança</h1>
      <p className="text-center text-sm text-muted-foreground">
        PIN de 6 dígitos exigido para confirmar envios PIX. Diferente da sua senha de login.
      </p>
      <form onSubmit={onSubmit} className="w-full space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <div className="space-y-1.5">
          <Label htmlFor="password">Senha atual</Label>
          <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="key">Nova chave (6 dígitos)</Label>
          <Input id="key" inputMode="numeric" maxLength={6} required value={key} onChange={(e) => setKey(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirmar chave</Label>
          <Input id="confirm" inputMode="numeric" maxLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ''))} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-success">Chave de segurança salva.</p>}
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Salvando…' : 'Salvar chave'}
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => router.push('/app/enviar')}>
          Ir para enviar PIX
        </Button>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: `tsc --noEmit` limpo**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add app/app/config/seguranca/page.tsx
git commit -m "feat(ui): tela para definir chave de segurança em /app/config/seguranca"
```

---

### Task 6: UI — enviar PIX (`/app/enviar`)

**Files:**
- Create: `app/app/enviar/page.tsx`

Fluxo de uma tela: destinatário (chave PIX + tipo + nome) → valor (com botão "usar saldo total") → resumo (taxa, total debitado, calculado client-side via `cashOut`/preview do `/api/conta` para `aMax`, mas a fonte da verdade é o `POST /api/enviar`) → chave de segurança → confirmar. Estados: formulário, processando, sucesso (comprovante), erro (com mensagem específica, inclui chave bloqueada e chave não configurada).

`idempotencyKey` é gerada uma vez por sessão de formulário com `crypto.randomUUID()` e renovada após sucesso/erro definitivo, para que um duplo clique não crie duas transações mas uma nova tentativa (após erro) use uma chave nova.

- [ ] **Step 1: Implementar `app/app/enviar/page.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatBRL, parseBRLToCents } from '@/src/domain/money';
import { cashOut } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';

const PIX_KEY_TYPES = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'phone', label: 'Telefone' },
  { value: 'random', label: 'Chave aleatória' },
] as const;

interface Result {
  transacaoId: string;
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
  status: string;
  bspayRef?: string;
}

export default function EnviarPage() {
  const [pixKey, setPixKey] = useState('');
  const [pixKeyType, setPixKeyType] = useState<typeof PIX_KEY_TYPES[number]['value']>('cpf');
  const [recipientName, setRecipientName] = useState('');
  const [valor, setValor] = useState('');
  const [securityKey, setSecurityKey] = useState('');
  const [saldo, setSaldo] = useState<number | null>(null);
  const [aMaxCents, setAMaxCents] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    fetch('/api/conta').then(async (r) => {
      if (!r.ok) return;
      const j = await r.json();
      setSaldo(j.saldoDisponivelCents);
      setAMaxCents(j.aMaxCents);
    });
  }, []);

  const amountCents = parseBRLToCents(valor);
  let preview: { feeCents: number; totalDebitCents: number } | null = null;
  if (amountCents > 0) {
    try { preview = cashOut(amountCents, DEFAULT_FEE_CONFIG.cashOut); } catch { preview = null; }
  }

  function useFullBalance() {
    if (aMaxCents != null && aMaxCents > 0) setValor(formatBRL(aMaxCents).replace(/[^\d,]/g, ''));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (amountCents <= 0) { setError('Informe um valor válido.'); return; }
    if (!pixKey.trim() || !recipientName.trim()) { setError('Informe a chave PIX e o nome do destinatário.'); return; }
    if (!/^\d{6}$/.test(securityKey)) { setError('Informe sua chave de segurança (6 dígitos).'); return; }

    setPending(true);
    const res = await fetch('/api/enviar', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amountCents, pixKey, pixKeyType, recipientName, securityKey, idempotencyKey }),
    });
    setPending(false);

    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      if (j.code === 'KEY_NOT_SET') { setError('Você ainda não configurou uma chave de segurança.'); }
      else if (j.code === 'SECURITY_KEY_LOCKED') { setError('Chave de segurança bloqueada temporariamente após várias tentativas erradas.'); }
      else { setError(j.error ?? 'erro ao enviar PIX'); }
      setSecurityKey('');
      setIdempotencyKey(crypto.randomUUID());
      return;
    }

    const j = (await res.json()) as Result;
    setResult(j);
    setIdempotencyKey(crypto.randomUUID());
  }

  if (result) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-bold text-success">PIX enviado!</h1>
        <div className="w-full space-y-2 rounded-lg border bg-card p-6 text-left shadow-sm">
          <p><span className="text-muted-foreground">Valor enviado:</span> {formatBRL(result.amountCents)}</p>
          <p><span className="text-muted-foreground">Taxa:</span> {formatBRL(result.feeCents)}</p>
          <p><span className="text-muted-foreground">Total debitado:</span> {formatBRL(result.totalDebitCents)}</p>
          <p><span className="text-muted-foreground">Referência:</span> {result.bspayRef}</p>
        </div>
        <Button onClick={() => setResult(null)} className="w-full" size="lg">Fazer novo envio</Button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Enviar via PIX</h1>
      <form onSubmit={onSubmit} className="w-full space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <div className="space-y-1.5">
          <Label htmlFor="pixKeyType">Tipo de chave</Label>
          <select id="pixKeyType" value={pixKeyType}
                  onChange={(e) => setPixKeyType(e.target.value as typeof pixKeyType)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm">
            {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pixKey">Chave PIX do destinatário</Label>
          <Input id="pixKey" required value={pixKey} onChange={(e) => setPixKey(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="recipientName">Nome do destinatário</Label>
          <Input id="recipientName" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
          <p className="text-xs text-muted-foreground">Confira o nome antes de confirmar — o PIX é irreversível.</p>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="valor">Valor (R$)</Label>
            {aMaxCents != null && (
              <button type="button" onClick={useFullBalance} className="text-xs text-primary underline">
                usar saldo total ({formatBRL(aMaxCents)})
              </button>
            )}
          </div>
          <Input id="valor" inputMode="decimal" placeholder="0,00" required value={valor} onChange={(e) => setValor(e.target.value)} />
          {saldo != null && <p className="text-xs text-muted-foreground">Saldo disponível: {formatBRL(saldo)}</p>}
        </div>
        {preview && (
          <div className="rounded-md border bg-background p-3 text-sm">
            <p>Destinatário recebe: <strong>{formatBRL(amountCents)}</strong></p>
            <p>Taxa: {formatBRL(preview.feeCents)}</p>
            <p>Total debitado do seu saldo: <strong>{formatBRL(preview.totalDebitCents)}</strong></p>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="securityKey">Chave de segurança (6 dígitos)</Label>
          <Input id="securityKey" type="password" inputMode="numeric" maxLength={6} required
                 value={securityKey} onChange={(e) => setSecurityKey(e.target.value.replace(/\D/g, ''))} />
          <Link href="/app/config/seguranca" className="text-xs text-primary underline">
            ainda não tenho uma chave de segurança
          </Link>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <p className="text-xs text-warning">Atenção: pagamentos via PIX são irreversíveis.</p>
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Enviando…' : 'Confirmar envio'}
        </Button>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: `tsc --noEmit` limpo**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add app/app/enviar/page.tsx
git commit -m "feat(ui): formulário de envio PIX em /app/enviar"
```

---

### Task 7: Dashboard — link para `/app/enviar`

**Files:**
- Modify: `app/app/page.tsx`

Atualmente o dashboard tem um único card linkando para `/app/receber` (ícone `ArrowDownLeft`, `text-success`). Adicionar um segundo card para `/app/enviar` com ícone `ArrowUpRight` e `text-destructive` (saída de dinheiro), mantendo o mesmo padrão visual.

- [ ] **Step 1: Ler o arquivo atual**

Run: `cat app/app/page.tsx` (ou usar a ferramenta Read) — confirmar a estrutura exata do card existente antes de editar.

- [ ] **Step 2: Adicionar o card de envio**

Adicionar, após o card de "Receber via PIX", um segundo `<Link>` idêntico em estrutura mas com:
- `href="/app/enviar"`
- ícone `ArrowUpRight` (de `lucide-react`, junto de `ArrowDownLeft` no import existente) com classe `text-destructive`
- título "Enviar via PIX"
- subtítulo "Transferência com chave de segurança"

```tsx
<Link
  href="/app/enviar"
  className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
>
  <ArrowUpRight className="size-6 text-destructive" />
  <div>
    <p className="font-medium">Enviar via PIX</p>
    <p className="text-sm text-muted-foreground">Transferência com chave de segurança</p>
  </div>
</Link>
```

E atualizar o import:
```tsx
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
```

- [ ] **Step 3: `tsc --noEmit` limpo**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat(ui): dashboard link to /app/enviar"
```

---

### Task 8: Verificação final — suíte completa, cobertura, tipos

**Files:** nenhum (apenas verificação)

- [ ] **Step 1: Suíte completa**

Run: `corepack pnpm test`
Expected: todos os arquivos passam (suíte anterior tinha 19 arquivos / 98 testes; após este plano, +4 arquivos / +20 testes aproximadamente).

- [ ] **Step 2: Cobertura**

Run: `corepack pnpm test:cov`
Expected: sem regressão relevante de cobertura; `src/services/envio.ts` e as novas rotas com cobertura de statements/branches consistente com o restante do projeto (>80%).

- [ ] **Step 3: Tipos**

Run: `corepack pnpm exec tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Se algo precisar de ajuste, corrigir e commitar separadamente**

Se a cobertura revelar um branch não testado relevante (ex.: `SecurityKeyLockedError` → 423 em `/api/enviar`), adicionar um teste cobrindo esse caso e commitar.

---

## Pós-implementação (fora deste plano)

- **Reconciliação de cash-out** (spec §10.3): job periódico que consulta `consultar-transação` na bspay para transações `processing` há mais de X minutos — fica para um plano futuro de "jobs/reconciliação".
- **Contatos/Favoritos** (`/app/contatos`, spec §12.8): salvar destinatários após envio com sucesso — plano futuro independente.
- **Auditoria** (`audit_log`, spec §11.9): registrar tentativas de envio/chave de segurança — plano futuro transversal (idealmente um middleware/helper único usado por todos os endpoints sensíveis, não duplicado ad-hoc neste plano).
