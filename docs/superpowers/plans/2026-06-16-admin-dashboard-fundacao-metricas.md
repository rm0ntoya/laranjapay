# Dashboard Admin — Fundação + Métricas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a base segura do painel admin (`/admin`, gate por role) e a tela de Visão geral com métricas completas do negócio + gráficos.

**Architecture:** Role `admin` em `users` + gate duplo (rota `beforeLoad` E `adminMiddleware` em toda server fn, ambos server-side). Métricas agregadas em SQL via service puro testável; saldo real do BSPay via novo método `getBalance` (caminho node:https+Fixie já existente). UI em rota TanStack com recharts.

**Tech Stack:** TanStack Start, Vite, Drizzle ORM + Postgres (Neon), recharts, Vitest. Codebase oficial: branch `frontend-tanstack-migration`.

**Spec:** `docs/superpowers/specs/2026-06-16-admin-dashboard-fundacao-metricas-design.md`

---

## Convenções do projeto (ler antes)

- Dinheiro sempre em **centavos** (`bigint` mode number).
- Server fn: `createServerFn({ method }).middleware([...]).inputValidator(zod).handler(async ({ context, data }) => {...})`. Dentro do handler, importar db/services via `await import(...)` dinâmico (padrão de `src/lib/api/contatos.functions.ts`).
- DB no handler: `const { getDb } = await import('@/lib/server/db.server'); const db = getDb();`
- Erros: `ForbiddenError`, `DomainError`, `NotFoundError` de `@/lib/errors`.
- Testes de integração: `import { testDb } from '@/test/db'`, `ensureMigrated`, `truncateAll`, `createUser` (factory). Rodar um arquivo: `npx vitest run <arquivo>`.
- IP do cliente: `clientIpFrom(headers)` de `@/lib/server/rate-limit`; headers via `getRequestHeaders()` de `@tanstack/react-start/server`.
- Após cada migration de schema: `npx drizzle-kit generate` (gera SQL em `./migrations`).

---

## File Structure

**Criar:**
- `src/services/admin/access.ts` — `getAdminRole`, `assertAdmin`, `adminAudit`.
- `src/services/admin/access.test.ts`
- `src/services/admin/metrics.ts` — agregações de métricas (funções pequenas + `obterMetricasAdmin`).
- `src/services/admin/metrics.test.ts`
- `src/lib/api/admin.functions.ts` — `adminMiddleware`, `getAdminFn`, `getAdminMetricsFn`, `getAdminBalanceFn`.
- `src/routes/admin.tsx` — layout + gate.
- `src/routes/admin.index.tsx` — visão geral (cards + gráficos + seletor de período).
- `src/components/admin/AdminShell.tsx` — sidebar/layout do painel.
- `src/components/admin/MetricCard.tsx` — card de métrica (valor + variação + sparkline).

**Modificar:**
- `src/db/schema/users.ts` — enum `userRole` + coluna `role`.
- `src/test/factories.ts` — `createUser` aceita `role`.
- `src/lib/bspay/types.ts` — `BalanceResult` + `getBalance` no `BspayClient`.
- `src/lib/bspay/mock.ts` — `getBalance` mock.
- `src/lib/bspay/real.ts` — `getBalance` real (GET via proxy).
- `migrations/` — nova migration gerada.

---

## Task 1: Role de admin no schema + factory

**Files:**
- Modify: `src/db/schema/users.ts`
- Modify: `src/test/factories.ts`
- Create: `migrations/<gerada>.sql` (via drizzle-kit)

- [ ] **Step 1: Adicionar enum + coluna role em users**

Em `src/db/schema/users.ts`, após o `userStatus` enum, adicionar:

```ts
export const userRole = pgEnum('user_role', ['user', 'admin']);
```

E dentro de `users` (após `status: ...`):

```ts
  role: userRole('role').notNull().default('user'),
```

- [ ] **Step 2: Atualizar a factory de teste para aceitar role**

Em `src/test/factories.ts`, no tipo de overrides do `createUser`, adicionar `role: 'user' | 'admin';` e no `.values({...})` de users adicionar `role: overrides.role ?? 'user',`.

```ts
export async function createUser(overrides: Partial<{
  kycStatus: typeof users.$inferInsert['kycStatus'];
  status: 'active' | 'suspended';
  role: 'user' | 'admin';
  saldo: number;
  dailyLimit: number;
}> = {}) {
  n += 1;
  const [u] = await testDb.insert(users).values({
    email: `user${n}@test.com`,
    cpf: String(10000000000 + n),
    passwordHash: 'x',
    kycStatus: overrides.kycStatus ?? 'approved',
    status: overrides.status ?? 'active',
    role: overrides.role ?? 'user',
  }).returning();
  const [c] = await testDb.insert(contas).values({
    userId: u.id,
    saldoDisponivelCents: overrides.saldo ?? 0,
    dailyLimitCents: overrides.dailyLimit ?? 500000,
  }).returning();
  return { user: u, conta: c };
}
```

- [ ] **Step 3: Gerar a migration**

Run: `npx drizzle-kit generate`
Expected: cria um arquivo `migrations/XXXX_*.sql` com `CREATE TYPE "user_role"` e `ALTER TABLE "users" ADD COLUMN "role"`. Conferir que é só aditivo (sem DROP).

- [ ] **Step 4: Aplicar no banco de teste e verificar tipos**

Run: `npx vitest run src/test/db.smoke.test.ts`
Expected: PASS (a migration roda no `ensureMigrated`).
Run: `npx tsc --noEmit 2>&1 | grep -E "users.ts|factories.ts" | grep "error TS"`
Expected: vazio.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/users.ts src/test/factories.ts migrations/
git commit -m "feat(admin): role de admin em users + factory"
```

---

## Task 2: BSPay `getBalance` — contrato + mock

**Files:**
- Modify: `src/lib/bspay/types.ts`
- Modify: `src/lib/bspay/mock.ts`

- [ ] **Step 1: Adicionar BalanceResult e getBalance ao contrato**

Em `src/lib/bspay/types.ts`, adicionar antes de `BspayClient`:

```ts
export interface BalanceResult {
  availableCents: number;
  blockedCents: number;
  pendingCents: number;
  totalCents: number;
}
```

E dentro de `BspayClient`:

```ts
  getBalance(): Promise<BalanceResult>;
```

- [ ] **Step 2: Implementar no mock**

Em `src/lib/bspay/mock.ts`, dentro do objeto retornado por `createMockBspay`, adicionar:

```ts
    async getBalance() {
      return { availableCents: 1_000_000, blockedCents: 0, pendingCents: 0, totalCents: 1_000_000 };
    },
```

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -E "bspay/(types|mock)" | grep "error TS"`
Expected: vazio (o mock agora satisfaz o contrato).

- [ ] **Step 4: Commit**

```bash
git add src/lib/bspay/types.ts src/lib/bspay/mock.ts
git commit -m "feat(bspay): contrato getBalance + mock"
```

---

## Task 3: BSPay `getBalance` — implementação real

**Files:**
- Modify: `src/lib/bspay/real.ts`
- Modify: `src/lib/bspay/real.test.ts`

- [ ] **Step 1: Teste — getBalance extrai o BRL de data.balances**

Em `src/lib/bspay/real.test.ts`, adicionar um teste. O `createRealBspay` aceita `fetchImpl` (mock). A resposta da BSPay tem `data.balances[]` com valores em **reais**; o método converte para centavos e escolhe `currency === 'BRL'`.

```ts
it('getBalance extrai o saldo BRL e converte para centavos', async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({
    data: { balances: [
      { currency: 'USDT', available: 10, blocked: 0, pending: 0, total: 10 },
      { currency: 'BRL', available: 1234.56, blocked: 7.0, pending: 1.0, total: 1242.56 },
    ] },
  }), { status: 200 })) as unknown as typeof fetch;

  const client = createRealBspay({
    baseUrl: 'https://api.test/v2', clientId: 'id', clientSecret: 'secret',
    postbackUrl: 'https://app/webhook', fetchImpl,
  });
  // getBalance faz GET; o adapter usa o mesmo getToken (que também passa por fetchImpl).
  const bal = await client.getBalance();
  expect(bal).toEqual({ availableCents: 123456, blockedCents: 700, pendingCents: 100, totalCents: 124256 });
});
```

Nota: `getToken` faz um POST a `/oauth/token`. O `fetchImpl` acima retorna sempre o JSON de balances; como `getToken` espera `{ access_token }`, ajustar o mock para responder por path:

```ts
  const fetchImpl = (async (url: string) => {
    if (String(url).includes('/oauth/token')) {
      return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: { balances: [
      { currency: 'USDT', available: 10, blocked: 0, pending: 0, total: 10 },
      { currency: 'BRL', available: 1234.56, blocked: 7.0, pending: 1.0, total: 1242.56 },
    ] } }), { status: 200 });
  }) as unknown as typeof fetch;
```

- [ ] **Step 2: Rodar o teste e ver falhar**

Run: `npx vitest run src/lib/bspay/real.test.ts -t "getBalance"`
Expected: FAIL (getBalance não existe no real).

- [ ] **Step 3: Implementar getBalance no real.ts**

Em `src/lib/bspay/real.ts`, adicionar um helper GET (espelhando `authedFetch`, mas método GET sem corpo) e o método. O `doFetch` já existe (node:https+proxy em produção, fetchImpl nos testes). Implementação:

```ts
    async getBalance(): Promise<BalanceResult> {
      const token = await getToken();
      const res = await doFetch(`${cfg.baseUrl}/account/balance`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      } as RequestInit);
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`bspay: /account/balance falhou (${res.status}): ${text.slice(0, 200)}`);
      }
      const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as { balances?: Array<Record<string, unknown>> };
      const brl = (data.balances ?? []).find((b) => String(b.currency) === 'BRL') ?? {};
      const toCents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
      return {
        availableCents: toCents(brl.available),
        blockedCents: toCents(brl.blocked),
        pendingCents: toCents(brl.pending),
        totalCents: toCents(brl.total),
      };
    },
```

Adicionar `BalanceResult` ao import de tipos no topo do arquivo:
`import type { BspayClient, CreateQrCodeInput, CreateQrCodeResult, MakePaymentInput, MakePaymentResult, BalanceResult } from './types';`

Nota sobre o `doFetch` em produção (node:https): o caminho `makeProxyPost` atual só faz POST. Para o GET, garantir que o branch de produção também aceite `method: 'GET'` sem body — `makeProxyPost` já lê `init.method` e só escreve body se houver; confirmar que passa `method: 'GET'` adiante (ajustar a assinatura de `doFetch`/`makeProxyPost` se necessário para repassar o método). Se o `doFetch` de produção ignorar GET, estender `makeProxyPost` para usar `init.method ?? 'POST'` (já é o caso).

- [ ] **Step 4: Rodar o teste e ver passar**

Run: `npx vitest run src/lib/bspay/real.test.ts`
Expected: PASS (todos, incluindo o novo getBalance).

- [ ] **Step 5: Commit**

```bash
git add src/lib/bspay/real.ts src/lib/bspay/real.test.ts
git commit -m "feat(bspay): getBalance real (GET /account/balance, BRL->centavos)"
```

---

## Task 4: Service de acesso admin — getAdminRole / assertAdmin / adminAudit

**Files:**
- Create: `src/services/admin/access.ts`
- Create: `src/services/admin/access.test.ts`

- [ ] **Step 1: Teste de acesso e auditoria**

Criar `src/services/admin/access.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { testDb } from '@/test/db';
import { ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { auditLog } from '@/db/schema';
import { getAdminRole, assertAdmin, adminAudit } from './access';
import { ForbiddenError } from '@/lib/errors';

describe('admin/access', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('getAdminRole retorna o role do usuário', async () => {
    const { user } = await createUser({ role: 'admin' });
    expect(await getAdminRole(testDb, user.id)).toBe('admin');
  });

  it('assertAdmin passa para admin e lança ForbiddenError para user comum', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: comum } = await createUser({ role: 'user' });
    await expect(assertAdmin(testDb, admin.id)).resolves.toBeUndefined();
    await expect(assertAdmin(testDb, comum.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('adminAudit grava uma linha em auditLog', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await adminAudit(testDb, {
      actorUserId: admin.id, action: 'admin.metrics.view', resource: 'metrics',
      ip: '1.2.3.4', userAgent: 'jest', result: 'success',
    });
    const rows = await testDb.select().from(auditLog).where(eq(auditLog.actorUserId, admin.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe('admin.metrics.view');
    expect(rows[0].ip).toBe('1.2.3.4');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/admin/access.test.ts`
Expected: FAIL (módulo `./access` não existe).

- [ ] **Step 3: Implementar access.ts**

Criar `src/services/admin/access.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, auditLog } from '@/db/schema';
import { ForbiddenError } from '@/lib/errors';

export async function getAdminRole(db: DB, userId: string): Promise<'user' | 'admin' | null> {
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return u?.role ?? null;
}

/** Lança ForbiddenError se o usuário não for admin. Decisão de acesso 100% server-side. */
export async function assertAdmin(db: DB, userId: string): Promise<void> {
  if ((await getAdminRole(db, userId)) !== 'admin') throw new ForbiddenError();
}

export interface AdminAuditInput {
  actorUserId: string;
  action: string;
  resource?: string;
  ip?: string;
  userAgent?: string;
  result: 'success' | 'failure';
}

export async function adminAudit(db: DB, input: AdminAuditInput): Promise<void> {
  await db.insert(auditLog).values({
    actorUserId: input.actorUserId,
    action: input.action,
    resource: input.resource ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    result: input.result,
  });
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/admin/access.test.ts`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/services/admin/access.ts src/services/admin/access.test.ts
git commit -m "feat(admin): service de acesso (getAdminRole, assertAdmin, adminAudit)"
```

---

## Task 5: Service de métricas — janelas + agregações

**Files:**
- Create: `src/services/admin/metrics.ts`
- Create: `src/services/admin/metrics.test.ts`

- [ ] **Step 1: Teste das agregações**

Criar `src/services/admin/metrics.test.ts`. Semeia transações e valida cada métrica. (Inserções diretas em `transacoes` via `testDb`.)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes } from '@/db/schema';
import { obterMetricasAdmin, resolveJanelas } from './metrics';

async function tx(userId: string, over: Partial<typeof transacoes.$inferInsert>) {
  await testDb.insert(transacoes).values({
    userId,
    direcao: over.direcao ?? 'cash_in',
    estado: over.estado ?? 'completed',
    valorBaseCents: over.valorBaseCents ?? 10000,
    taxaCents: over.taxaCents ?? 200,
    custoBspayCents: 0,
    liquidoCents: (over.valorBaseCents ?? 10000) - (over.taxaCents ?? 200),
    idempotencyKey: `k-${Math.random()}`,
    createdAt: over.createdAt ?? new Date(),
    contraparte: 'x',
  });
}

describe('admin/metrics', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('agrega entradas, saques, taxas, ticket médio e média de depósito (total)', async () => {
    const { user } = await createUser({ saldo: 50000 });
    await tx(user.id, { direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 200 });
    await tx(user.id, { direcao: 'cash_in', valorBaseCents: 30000, taxaCents: 600 });
    await tx(user.id, { direcao: 'cash_out', valorBaseCents: 20000, taxaCents: 400 });
    // ignorada (não-completed):
    await tx(user.id, { direcao: 'cash_in', estado: 'failed', valorBaseCents: 99999 });

    const m = await obterMetricasAdmin(testDb, 'total');
    expect(m.entradasCents).toBe(40000);      // 10000 + 30000
    expect(m.saquesCents).toBe(20000);
    expect(m.receitaTaxasCents).toBe(1200);    // 200 + 600 + 400
    expect(m.ticketMedioCents).toBe(20000);    // (10000+30000+20000)/3
    expect(m.mediaDepositoCents).toBe(20000);  // (10000+30000)/2
    expect(m.saldoTotalPlataformaCents).toBe(50000);
    expect(m.usuarios.total).toBe(1);
  });

  it('retenção: média de (saque − último depósito anterior) em dias', async () => {
    const { user } = await createUser({});
    const d0 = new Date('2026-06-01T00:00:00Z');
    const d3 = new Date('2026-06-04T00:00:00Z'); // 3 dias depois
    await tx(user.id, { direcao: 'cash_in', createdAt: d0 });
    await tx(user.id, { direcao: 'cash_out', createdAt: d3 });
    const m = await obterMetricasAdmin(testDb, 'total');
    expect(Math.round(m.retencaoMediaDias)).toBe(3);
  });

  it('resolveJanelas(7d) tem janela atual e anterior de mesmo tamanho', () => {
    const { atual, anterior } = resolveJanelas('7d', new Date('2026-06-16T12:00:00Z'));
    expect(anterior).not.toBeNull();
    const durAtual = atual.fim.getTime() - atual.inicio!.getTime();
    const durAnt = anterior!.fim.getTime() - anterior!.inicio!.getTime();
    expect(durAtual).toBe(durAnt);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/admin/metrics.test.ts`
Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar metrics.ts**

Criar `src/services/admin/metrics.ts`:

```ts
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, contas, users } from '@/db/schema';

export type Periodo = 'hoje' | '7d' | '30d' | 'total';

export interface Janela { inicio: Date | null; fim: Date; }
export interface Janelas { atual: Janela; anterior: Janela | null; }

const DIA_MS = 86_400_000;

/** Resolve janela atual e período anterior equivalente (para variação %). */
export function resolveJanelas(periodo: Periodo, agora = new Date()): Janelas {
  const fim = agora;
  if (periodo === 'total') return { atual: { inicio: null, fim }, anterior: null };
  const dias = periodo === 'hoje' ? 1 : periodo === '7d' ? 7 : 30;
  const inicio = new Date(fim.getTime() - dias * DIA_MS);
  const anteriorFim = inicio;
  const anteriorInicio = new Date(inicio.getTime() - dias * DIA_MS);
  return { atual: { inicio, fim }, anterior: { inicio: anteriorInicio, fim: anteriorFim } };
}

function janelaWhere(j: Janela) {
  const conds = [eq(transacoes.estado, 'completed'), lt(transacoes.createdAt, j.fim)];
  if (j.inicio) conds.push(gte(transacoes.createdAt, j.inicio));
  return and(...conds);
}

async function somaDirecao(db: DB, j: Janela, direcao: 'cash_in' | 'cash_out'): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${transacoes.valorBaseCents}), 0)` })
    .from(transacoes).where(and(janelaWhere(j), eq(transacoes.direcao, direcao)));
  return Number(r?.s ?? 0);
}

async function somaTaxas(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${transacoes.taxaCents}), 0)` })
    .from(transacoes).where(janelaWhere(j));
  return Number(r?.s ?? 0);
}

async function ticketMedio(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ a: sql<number>`coalesce(avg(${transacoes.valorBaseCents}), 0)` })
    .from(transacoes).where(janelaWhere(j));
  return Math.round(Number(r?.a ?? 0));
}

async function mediaDeposito(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ a: sql<number>`coalesce(avg(${transacoes.valorBaseCents}), 0)` })
    .from(transacoes).where(and(janelaWhere(j), eq(transacoes.direcao, 'cash_in')));
  return Math.round(Number(r?.a ?? 0));
}

async function saldoTotalPlataforma(db: DB): Promise<number> {
  const [r] = await db.select({
    s: sql<number>`coalesce(sum(${contas.saldoDisponivelCents} + ${contas.saldoALiberarCents}), 0)`,
  }).from(contas);
  return Number(r?.s ?? 0);
}

/** v1: média de (saque − último depósito completed anterior do mesmo usuário), em dias. */
async function retencaoMediaDias(db: DB, j: Janela): Promise<number> {
  const inicioCond = j.inicio ? sql`and co.created_at >= ${j.inicio}` : sql``;
  const [r] = await db.execute(sql`
    select coalesce(avg(extract(epoch from (co.created_at - ci.created_at)) / 86400), 0) as dias
    from transacoes co
    cross join lateral (
      select ci.created_at from transacoes ci
      where ci.user_id = co.user_id and ci.direcao = 'cash_in'
        and ci.estado = 'completed' and ci.created_at < co.created_at
      order by ci.created_at desc limit 1
    ) ci
    where co.direcao = 'cash_out' and co.estado = 'completed'
      and co.created_at < ${j.fim} ${inicioCond}
  `) as unknown as Array<{ dias: number }>;
  return Number(r?.dias ?? 0);
}

async function contadoresUsuarios(db: DB): Promise<{ total: number; ativos: number; kycPendente: number }> {
  const [r] = await db.select({
    total: sql<number>`count(*)`,
    ativos: sql<number>`count(*) filter (where ${users.status} = 'active')`,
    kycPendente: sql<number>`count(*) filter (where ${users.kycStatus} in ('pending','in_review'))`,
  }).from(users);
  return { total: Number(r?.total ?? 0), ativos: Number(r?.ativos ?? 0), kycPendente: Number(r?.kycPendente ?? 0) };
}

export interface AdminMetrics {
  periodo: Periodo;
  entradasCents: number;
  saquesCents: number;
  receitaTaxasCents: number;
  ticketMedioCents: number;
  mediaDepositoCents: number;
  saldoTotalPlataformaCents: number;
  retencaoMediaDias: number;
  usuarios: { total: number; ativos: number; kycPendente: number };
  variacao: { entradasPct: number | null; saquesPct: number | null; receitaTaxasPct: number | null };
}

function pct(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 1000) / 10;
}

export async function obterMetricasAdmin(db: DB, periodo: Periodo): Promise<AdminMetrics> {
  const { atual, anterior } = resolveJanelas(periodo);
  const [entradas, saques, taxas, ticket, media, saldoTotal, retencao, usuarios] = await Promise.all([
    somaDirecao(db, atual, 'cash_in'),
    somaDirecao(db, atual, 'cash_out'),
    somaTaxas(db, atual),
    ticketMedio(db, atual),
    mediaDeposito(db, atual),
    saldoTotalPlataforma(db),
    retencaoMediaDias(db, atual),
    contadoresUsuarios(db),
  ]);

  let variacao = { entradasPct: null as number | null, saquesPct: null as number | null, receitaTaxasPct: null as number | null };
  if (anterior) {
    const [eAnt, sAnt, tAnt] = await Promise.all([
      somaDirecao(db, anterior, 'cash_in'),
      somaDirecao(db, anterior, 'cash_out'),
      somaTaxas(db, anterior),
    ]);
    variacao = { entradasPct: pct(entradas, eAnt), saquesPct: pct(saques, sAnt), receitaTaxasPct: pct(taxas, tAnt) };
  }

  return {
    periodo,
    entradasCents: entradas,
    saquesCents: saques,
    receitaTaxasCents: taxas,
    ticketMedioCents: ticket,
    mediaDepositoCents: media,
    saldoTotalPlataformaCents: saldoTotal,
    retencaoMediaDias: retencao,
    usuarios,
    variacao,
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/admin/metrics.test.ts`
Expected: PASS (3 testes). Se a query de retenção falhar no driver, conferir que `db.execute(sql...)` retorna array de linhas (postgres-js retorna array direto).

- [ ] **Step 5: Commit**

```bash
git add src/services/admin/metrics.ts src/services/admin/metrics.test.ts
git commit -m "feat(admin): service de metricas (entradas, saques, taxas, ticket, retencao)"
```

---

## Task 6: Server fns admin — middleware + getAdminFn + métricas + saldo

**Files:**
- Create: `src/lib/api/admin.functions.ts`

- [ ] **Step 1: Implementar adminMiddleware e as fns**

Criar `src/lib/api/admin.functions.ts`. O `adminMiddleware` resolve userId da sessão, valida admin no banco e expõe `adminUserId` + ip/userAgent no context.

```ts
import { createServerFn, createMiddleware } from '@tanstack/react-start';
import { z } from 'zod';

export const adminMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { requireUserId } = await import('@/lib/session');
  const { getDb } = await import('@/lib/server/db.server');
  const { assertAdmin } = await import('@/services/admin/access');
  const { getRequestHeaders } = await import('@tanstack/react-start/server');
  const { clientIpFrom } = await import('@/lib/server/rate-limit');

  const userId = await requireUserId();
  await assertAdmin(getDb(), userId); // lança ForbiddenError se não-admin

  const headers = getRequestHeaders();
  const ip = clientIpFrom(headers);
  const userAgent = String((headers as Record<string, string | undefined>)['user-agent'] ?? '');
  return next({ context: { adminUserId: userId, ip, userAgent } });
});

export const getAdminFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getUserId } = await import('@/lib/session');
  const { getDb } = await import('@/lib/server/db.server');
  const { getAdminRole } = await import('@/services/admin/access');
  const userId = (await getUserId()) ?? null;
  if (!userId) return { userId: null, role: null as 'user' | 'admin' | null };
  return { userId, role: await getAdminRole(getDb(), userId) };
});

export const getAdminMetricsFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ periodo: z.enum(['hoje', '7d', '30d', 'total']) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterMetricasAdmin } = await import('@/services/admin/metrics');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    const metrics = await obterMetricasAdmin(db, data.periodo);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.metrics.view',
      resource: data.periodo, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return metrics;
  });

export const getAdminBalanceFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { bspay } = await import('@/lib/bspay/instance');
    try {
      return { ok: true as const, ...(await bspay.getBalance()) };
    } catch {
      return { ok: false as const, availableCents: 0, blockedCents: 0, pendingCents: 0, totalCents: 0 };
    }
  });
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -E "admin.functions" | grep "error TS"`
Expected: vazio.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/admin.functions.ts
git commit -m "feat(admin): server fns (adminMiddleware, getAdminFn, metricas, saldo)"
```

---

## Task 7: Rota-gate `/admin` + shell

**Files:**
- Create: `src/routes/admin.tsx`
- Create: `src/components/admin/AdminShell.tsx`

- [ ] **Step 1: AdminShell (layout)**

Criar `src/components/admin/AdminShell.tsx`. Sidebar simples no design system; itens não-implementados desabilitados.

```tsx
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { LayoutDashboard, Users, Percent, Bell, ShieldCheck } from 'lucide-react';

const NAV = [
  { to: '/admin', label: 'Visão geral', icon: LayoutDashboard, enabled: true },
  { to: '#', label: 'Usuários', icon: Users, enabled: false },
  { to: '#', label: 'Taxas', icon: Percent, enabled: false },
  { to: '#', label: 'Notificações', icon: Bell, enabled: false },
  { to: '#', label: 'Auditoria', icon: ShieldCheck, enabled: false },
];

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted/20">
      <div className="mx-auto flex max-w-[1500px] gap-6 p-4 lg:p-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <p className="mb-4 px-2 text-lg font-bold text-foreground">UltraPay <span className="text-muted-foreground">Admin</span></p>
          <nav className="space-y-1">
            {NAV.map((n) => n.enabled ? (
              <Link key={n.label} to={n.to} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-foreground hover:bg-muted">
                <n.icon className="h-4 w-4" /> {n.label}
              </Link>
            ) : (
              <span key={n.label} className="flex cursor-not-allowed items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted-foreground/60">
                <n.icon className="h-4 w-4" /> {n.label} <span className="ml-auto text-[10px]">em breve</span>
              </span>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Rota-gate admin.tsx**

Criar `src/routes/admin.tsx`. `beforeLoad` chama `getAdminFn`; sem sessão → `/auth`; não-admin → `notFound()` (não revela painel).

```tsx
import { createFileRoute, Outlet, redirect, notFound } from '@tanstack/react-router';
import { AdminShell } from '@/components/admin/AdminShell';
import { getAdminFn } from '@/lib/api/admin.functions';

export const Route = createFileRoute('/admin')({
  beforeLoad: async () => {
    const { userId, role } = await getAdminFn();
    if (!userId) throw redirect({ to: '/auth' });
    if (role !== 'admin') throw notFound();
  },
  component: () => (
    <AdminShell>
      <Outlet />
    </AdminShell>
  ),
});
```

- [ ] **Step 3: Build (regenera routeTree) e tipos**

Run: `npx vite build 2>&1 | grep -iE "error|✓ built" | tail -3`
Expected: `✓ built` (o plugin do TanStack registra `/admin` no routeTree). Sem erro de tipo.

- [ ] **Step 4: Commit**

```bash
git add src/routes/admin.tsx src/components/admin/AdminShell.tsx src/routeTree.gen.ts
git commit -m "feat(admin): rota-gate /admin (role server-side) + shell"
```

---

## Task 8: MetricCard + Visão geral (cards + gráficos + período)

**Files:**
- Create: `src/components/admin/MetricCard.tsx`
- Create: `src/routes/admin.index.tsx`

- [ ] **Step 1: MetricCard**

Criar `src/components/admin/MetricCard.tsx`:

```tsx
import type { ReactNode } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

export function MetricCard({ label, value, variacaoPct, icon }: {
  label: string; value: string; variacaoPct?: number | null; icon?: ReactNode;
}) {
  const up = (variacaoPct ?? 0) >= 0;
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}<span className="text-xs">{label}</span>
      </div>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
      {variacaoPct != null && (
        <p className={`mt-1 flex items-center gap-1 text-xs ${up ? 'text-emerald-600' : 'text-destructive'}`}>
          {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {Math.abs(variacaoPct)}% vs período anterior
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Página admin.index.tsx (cards + gráficos)**

Criar `src/routes/admin.index.tsx`. Usa `useQuery` (React Query) chamando `getAdminMetricsFn`/`getAdminBalanceFn`, seletor de período, recharts para o gráfico entradas×saídas (derivado dos cards — para o gráfico temporal completo, o spec prevê buckets; aqui v1 mostra um gráfico de barras comparando entradas/saídas/taxas do período, e a série temporal entra como melhoria do subsistema). Cards usam recharts via wrapper existente `@/components/ui/chart` quando precisar.

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, Percent, Users, Clock, TrendingUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import { getAdminMetricsFn, getAdminBalanceFn } from '@/lib/api/admin.functions';
import { MetricCard } from '@/components/admin/MetricCard';

export const Route = createFileRoute('/admin/')({
  head: () => ({ meta: [{ title: 'Admin — Visão geral' }] }),
  component: AdminOverview,
});

type Periodo = 'hoje' | '7d' | '30d' | 'total';
const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

function AdminOverview() {
  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const { data: m } = useQuery({ queryKey: ['admin-metrics', periodo], queryFn: () => getAdminMetricsFn({ data: { periodo } }) });
  const { data: bal } = useQuery({ queryKey: ['admin-balance'], queryFn: () => getAdminBalanceFn() });

  const chart = m ? [
    { nome: 'Entradas', valor: m.entradasCents, cor: '#10b981' },
    { nome: 'Saques', valor: m.saquesCents, cor: '#ef4444' },
    { nome: 'Taxas', valor: m.receitaTaxasCents, cor: '#0ea5e9' },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Visão geral</h1>
        <div className="flex gap-1 rounded-xl border border-border p-1">
          {(['hoje', '7d', '30d', 'total'] as Periodo[]).map((p) => (
            <button key={p} onClick={() => setPeriodo(p)}
              className={periodo === p ? 'rounded-lg bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground' : 'rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted'}>
              {p === 'hoje' ? 'Hoje' : p === 'total' ? 'Total' : p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Saldo BSPay" value={brl(bal?.availableCents ?? 0)} icon={<Wallet className="h-4 w-4" />} />
        <MetricCard label="Entradas" value={brl(m?.entradasCents ?? 0)} variacaoPct={m?.variacao.entradasPct} icon={<ArrowDownToLine className="h-4 w-4" />} />
        <MetricCard label="Saques" value={brl(m?.saquesCents ?? 0)} variacaoPct={m?.variacao.saquesPct} icon={<ArrowUpFromLine className="h-4 w-4" />} />
        <MetricCard label="Receita de taxas" value={brl(m?.receitaTaxasCents ?? 0)} variacaoPct={m?.variacao.receitaTaxasPct} icon={<Percent className="h-4 w-4" />} />
        <MetricCard label="Ticket médio" value={brl(m?.ticketMedioCents ?? 0)} icon={<TrendingUp className="h-4 w-4" />} />
        <MetricCard label="Média de depósito" value={brl(m?.mediaDepositoCents ?? 0)} icon={<ArrowDownToLine className="h-4 w-4" />} />
        <MetricCard label="Saldo na plataforma" value={brl(m?.saldoTotalPlataformaCents ?? 0)} icon={<Wallet className="h-4 w-4" />} />
        <MetricCard label="Retenção média" value={`${(m?.retencaoMediaDias ?? 0).toFixed(1)} dias`} icon={<Clock className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-3 text-sm font-semibold text-foreground">Entradas × Saques × Taxas</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <XAxis dataKey="nome" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => brl(Number(v))} width={80} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => brl(Number(v))} />
                <Bar dataKey="valor" radius={[6, 6, 0, 0]}>
                  {chart.map((c) => <Cell key={c.nome} fill={c.cor} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground"><Users className="h-4 w-4" /> Usuários</p>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><span className="text-muted-foreground">Total</span><b>{m?.usuarios.total ?? 0}</b></li>
            <li className="flex justify-between"><span className="text-muted-foreground">Ativos</span><b>{m?.usuarios.ativos ?? 0}</b></li>
            <li className="flex justify-between"><span className="text-muted-foreground">KYC pendente</span><b>{m?.usuarios.kycPendente ?? 0}</b></li>
          </ul>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Build e tipos**

Run: `npx vite build 2>&1 | grep -iE "error|✓ built" | tail -3`
Expected: `✓ built`, sem erro de tipo. `/admin/` registrado no routeTree.

- [ ] **Step 4: Commit**

```bash
git add src/components/admin/MetricCard.tsx src/routes/admin.index.tsx src/routeTree.gen.ts
git commit -m "feat(admin): visao geral (cards de metrica + grafico + periodo)"
```

---

## Task 9: Verificação final

**Files:** nenhum (só execução)

- [ ] **Step 1: Suíte completa**

Run: `npx vitest run`
Expected: tudo verde (inclui os novos testes de access e metrics).

- [ ] **Step 2: Typecheck (ignorando o erro pré-existente do vite.config)**

Run: `npx tsc --noEmit 2>&1 | grep "error TS" | grep -v "vite.config"`
Expected: vazio.

- [ ] **Step 3: Build de produção**

Run: `npx vite build 2>&1 | tail -5`
Expected: `✓ built` + `.vercel/output` gerado.

- [ ] **Step 4: Promover primeiro admin (manual, documentar)**

Após deploy, marcar um admin no banco de produção:
`UPDATE users SET role='admin' WHERE email='<seu-email>';`
(Rodar via SQL editor da Neon ou script one-off com a connection string — não commitar a string.)

- [ ] **Step 5: Commit final (se houver ajustes)**

```bash
git add -A && git commit -m "chore(admin): verificacao final fundacao + metricas"
```

---

## Notas de cobertura do spec

- §3.1 role → Task 1. §3.3 gate duplo → Task 6 (middleware) + Task 7 (rota). §3.4 auditoria → Task 4 + uso na Task 6. §3.6 shell → Task 7.
- §4.2 todas as métricas → Task 5. §4.3 retenção v1 → Task 5 (`retencaoMediaDias`). §4.4 gráficos → Task 8. §4.5 cache do saldo → Task 6 (degrada em erro; cache de 30s pode ser adicionado no `instance`/fn como melhoria — não bloqueia o v1).
- §5 getBalance → Tasks 2-3. §8 testes → Tasks 4,5 + Task 9.

## Pendências conhecidas (não bloqueiam o v1, viram melhoria)

- Série temporal real (buckets por dia/hora) para o gráfico de linha entradas×saídas — o v1 entrega gráfico de barras agregado. Adicionar `seriePorDia(db, janela)` depois.
- Cache de 30s do saldo BSPay (rate-limit) — adicionar memo no `instance` quando necessário.
