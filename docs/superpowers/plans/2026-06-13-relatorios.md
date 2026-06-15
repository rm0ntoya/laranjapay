# Relatórios (Plano 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement `/app/relatorios` (spec §12.6): a backend report aggregation service plus a UI showing entradas×saídas por período (gráfico), total de taxas pagas, volume movimentado, ticket médio, and saldo ao longo do tempo, with period (de/ate) and grouping (dia/semana/mês) filters.

**Architecture:** `src/services/relatorios.ts` (`obterRelatorio`) aggregates completed transactions and ledger entries into a time series — implemented with plain Drizzle queries + in-memory JS aggregation (no raw SQL), following the same pattern as `src/services/extrato.ts`. A thin REST route `app/api/transacoes` style at `app/api/relatorios/route.ts` exposes it. The UI at `app/app/relatorios/page.tsx` renders filters, summary cards, and two dependency-free SVG charts (`app/app/relatorios/charts.tsx`) with accessible table fallbacks. A dashboard link is added to `/app`.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Drizzle ORM, Vitest, Tailwind v4, lucide-react. No new dependencies (charts are hand-rolled SVG to avoid adding a charting library for two simple visualizations).

---

## Context for implementers

- America/Sao_Paulo has a **fixed UTC-3 offset** (no DST since 2019). All "civil date" bucketing converts `Date` (UTC) to São Paulo civil date via `new Date(d.getTime() - 3*60*60*1000)` and then reads `getUTC*()` parts of the shifted date — this is the established trick, do not use `Intl`/`toLocaleString` for bucketing (only for display, as `src/domain/transacao.ts`'s `formatDateTime` already does).
- `DomainError` (`src/lib/errors.ts`) is the established error type: `new DomainError(message, code)`. Routes map it to `NextResponse.json({ error: err.message, code: err.code }, { status: 400 })` — see `app/api/transacoes/route.ts` for the exact established pattern. New codes for this plano: `INVALID_PERIOD` (reuse, already exists from Plano 5) and `INVALID_AGRUPAMENTO` (new).
- `requireUserId()` from `@/src/lib/session` returns the session user id or throws — routes catch and return 401.
- `formatBRL(cents)` from `@/src/domain/money` formats integer cents as `R$ x,xx`.
- Test DB helpers: `ensureMigrated()`, `truncateAll()`, `testDb` from `@/src/test/db`; `createUser()` from `@/src/test/factories` creates a `users` row **and** a `contas` row (with `saldoDisponivelCents` overridable), returns `{ user, conta }`.
- Schema: `src/db/schema/transacoes.ts` exports `transacoes` (fields: `id, userId, direcao('cash_in'|'cash_out'), estado, valorBaseCents, taxaCents, custoBspayCents, liquidoCents, contraparte, bspayRef, idempotencyKey, createdAt`) and `ledgerEntries` (fields: `id, contaId, transacaoId, categoria('bruto'|'taxa'|'estorno'), valorCents` (signed), `createdAt`). `src/db/schema/contas.ts` exports `contas` (`id, userId, saldoDisponivelCents, ...`).

---

### Task 1: Serviço de relatórios (`src/services/relatorios.ts`)

**Files:**
- Create: `src/services/relatorios.ts`
- Test: `src/services/relatorios.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/services/relatorios.test.ts`:

```typescript
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes, ledgerEntries } from '@/src/db/schema';
import { obterRelatorio } from './relatorios';
import { DomainError } from '@/src/lib/errors';

async function inserirTx(
  userId: string,
  contaId: string,
  overrides: Partial<typeof transacoes.$inferInsert> = {},
  ledgerDeltas: number[] = [],
) {
  const [tx] = await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoBspayCents: 0,
    liquidoCents: 9750,
    idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  }).returning();

  for (const valorCents of ledgerDeltas) {
    await testDb.insert(ledgerEntries).values({
      contaId, transacaoId: tx.id, categoria: 'bruto', valorCents,
      createdAt: tx.createdAt,
    });
  }
  return tx;
}

const D = (s: string) => new Date(`${s}T12:00:00.000Z`); // meio-dia UTC = 09:00 SP, mesmo dia civil

describe('obterRelatorio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('aggregates entradas/saidas/saldo per day within an explicit range, zero-filling empty days', async () => {
    const { user, conta } = await createUser();

    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, liquidoCents: 9750,
      createdAt: D('2026-06-01'),
    }, [9750]);

    await inserirTx(user.id, conta.id, {
      direcao: 'cash_out', estado: 'completed',
      valorBaseCents: 5000, taxaCents: 100, liquidoCents: -5100,
      createdAt: D('2026-06-03'),
    }, [-5100]);

    const result = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-03', agrupamento: 'dia',
    });

    expect(result.serie).toEqual([
      { periodo: '2026-06-01', entradasCents: 10000, saidasCents: 0, saldoCents: 9750 },
      { periodo: '2026-06-02', entradasCents: 0, saidasCents: 0, saldoCents: 9750 },
      { periodo: '2026-06-03', entradasCents: 0, saidasCents: 5100, saldoCents: 4650 },
    ]);
    expect(result.totalTaxasCents).toBe(350);
    expect(result.volumeCents).toBe(15000);
    expect(result.totalTransacoes).toBe(2);
    expect(result.ticketMedioCents).toBe(7500);
  });

  it('includes a baseline saldo from ledger entries before the period start', async () => {
    const { user, conta } = await createUser();

    // entrada anterior ao período: já compõe o saldo inicial
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 20000, taxaCents: 500, liquidoCents: 19500,
      createdAt: D('2026-05-20'),
    }, [19500]);

    const result = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-01', agrupamento: 'dia',
    });

    expect(result.serie).toEqual([
      { periodo: '2026-06-01', entradasCents: 0, saidasCents: 0, saldoCents: 19500 },
    ]);
  });

  it('groups by week (Monday start) and by month', async () => {
    const { user, conta } = await createUser();

    // 2026-06-01 é uma segunda-feira; 2026-06-08 é a próxima segunda
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 1000, taxaCents: 0, liquidoCents: 1000,
      createdAt: D('2026-06-02'), // mesma semana de 06-01
    }, [1000]);
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 2000, taxaCents: 0, liquidoCents: 2000,
      createdAt: D('2026-06-09'), // semana seguinte
    }, [2000]);

    const porSemana = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-09', agrupamento: 'semana',
    });
    expect(porSemana.serie.map((p) => p.periodo)).toEqual(['2026-06-01', '2026-06-08']);
    expect(porSemana.serie[0].entradasCents).toBe(1000);
    expect(porSemana.serie[1].entradasCents).toBe(2000);

    const porMes = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-09', agrupamento: 'mes',
    });
    expect(porMes.serie.map((p) => p.periodo)).toEqual(['2026-06']);
    expect(porMes.serie[0].entradasCents).toBe(3000);
  });

  it('defaults to a 30-day window ending today (America/Sao_Paulo) when no filters given', async () => {
    const { user } = await createUser();
    const result = await obterRelatorio(testDb, user.id, {});
    expect(result.serie).toHaveLength(30);
  });

  it('only considers estado="completed" transactions', async () => {
    const { user, conta } = await createUser();
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'processing',
      valorBaseCents: 10000, taxaCents: 250, liquidoCents: 9750,
      createdAt: D('2026-06-01'),
    });

    const result = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-01', agrupamento: 'dia',
    });
    expect(result.serie[0].entradasCents).toBe(0);
    expect(result.totalTransacoes).toBe(0);
  });

  it('throws INVALID_PERIOD when ate is before de', async () => {
    const { user } = await createUser();
    await expect(obterRelatorio(testDb, user.id, { de: '2026-06-10', ate: '2026-06-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });

  it('throws INVALID_PERIOD for malformed dates', async () => {
    const { user } = await createUser();
    await expect(obterRelatorio(testDb, user.id, { de: 'not-a-date', ate: '2026-06-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });

  it('throws INVALID_AGRUPAMENTO for an unknown grouping', async () => {
    const { user } = await createUser();
    // @ts-expect-error - testando valor inválido
    await expect(obterRelatorio(testDb, user.id, { agrupamento: 'ano' }))
      .rejects.toMatchObject({ code: 'INVALID_AGRUPAMENTO' });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `corepack pnpm exec vitest run src/services/relatorios.test.ts`
Expected: FAIL — `Cannot find module './relatorios'` (file doesn't exist yet).

- [ ] **Step 3: Implement `src/services/relatorios.ts`**

```typescript
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { contas, ledgerEntries, transacoes } from '@/src/db/schema';
import { DomainError } from '@/src/lib/errors';

export type Agrupamento = 'dia' | 'semana' | 'mes';

export interface RelatorioFiltros {
  de?: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  ate?: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  agrupamento?: Agrupamento;
}

export interface RelatorioSeriePonto {
  periodo: string; // yyyy-mm-dd (dia/semana, início da semana=segunda) ou yyyy-mm (mes)
  entradasCents: number;
  saidasCents: number;
  saldoCents: number; // saldo acumulado ao final do período
}

export interface RelatorioResultado {
  serie: RelatorioSeriePonto[];
  totalTaxasCents: number;
  volumeCents: number;
  ticketMedioCents: number;
  totalTransacoes: number;
}

const AGRUPAMENTOS: Agrupamento[] = ['dia', 'semana', 'mes'];
const DIA_MS = 24 * 60 * 60 * 1000;
// America/Sao_Paulo é UTC-3 fixo (sem horário de verão desde 2019).
const SP_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Converte um instante UTC para a "data civil deslocada" usada para extrair dia/semana/mês em SP. */
function toSaoPauloShifted(d: Date): Date {
  return new Date(d.getTime() - SP_OFFSET_MS);
}

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** d é uma data deslocada para SP (ver toSaoPauloShifted). Retorna a chave do período. */
function periodKey(d: Date, agrupamento: Agrupamento): string {
  if (agrupamento === 'mes') return fmtDate(d).slice(0, 7);
  if (agrupamento === 'dia') return fmtDate(d);
  const dow = d.getUTCDay(); // 0=domingo..6=sábado
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return fmtDate(new Date(d.getTime() + diffToMonday * DIA_MS));
}

/** Gera as chaves de período (em ordem) cobrindo [deStr, ateStr], ambos yyyy-mm-dd civis em SP. */
function generatePeriodKeys(deStr: string, ateStr: string, agrupamento: Agrupamento): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  let cursor = new Date(`${deStr}T00:00:00.000Z`);
  const end = new Date(`${ateStr}T00:00:00.000Z`);
  while (cursor.getTime() <= end.getTime()) {
    const key = periodKey(cursor, agrupamento);
    if (!seen.has(key)) { seen.add(key); keys.push(key); }
    cursor = new Date(cursor.getTime() + DIA_MS);
  }
  return keys;
}

export async function obterRelatorio(
  db: DB, userId: string, filtros: RelatorioFiltros = {},
): Promise<RelatorioResultado> {
  const agrupamento = filtros.agrupamento ?? 'dia';
  if (!AGRUPAMENTOS.includes(agrupamento)) {
    throw new DomainError('agrupamento inválido', 'INVALID_AGRUPAMENTO');
  }

  const hojeSP = toSaoPauloShifted(new Date());
  const ateStr = filtros.ate ?? fmtDate(hojeSP);
  const ate = new Date(`${ateStr}T00:00:00.000Z`);
  if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');

  const deStr = filtros.de ?? fmtDate(new Date(ate.getTime() - 29 * DIA_MS));
  const de = new Date(`${deStr}T00:00:00.000Z`);
  if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');

  if (de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  // Limites em UTC correspondentes ao início do dia "de" e ao fim do dia "ate", em SP.
  const deUtc = new Date(de.getTime() + SP_OFFSET_MS);
  const ateUtc = new Date(ate.getTime() + SP_OFFSET_MS + DIA_MS - 1);

  const [conta] = await db.select({ id: contas.id }).from(contas).where(eq(contas.userId, userId));
  const contaId = conta?.id;

  const [txs, ledgerNoPeriodo, ledgerAntes] = await Promise.all([
    db.select().from(transacoes)
      .where(and(
        eq(transacoes.userId, userId),
        eq(transacoes.estado, 'completed'),
        gte(transacoes.createdAt, deUtc),
        lte(transacoes.createdAt, ateUtc),
      ))
      .orderBy(asc(transacoes.createdAt)),
    contaId
      ? db.select({ valorCents: ledgerEntries.valorCents, createdAt: ledgerEntries.createdAt })
        .from(ledgerEntries)
        .where(and(
          eq(ledgerEntries.contaId, contaId),
          gte(ledgerEntries.createdAt, deUtc),
          lte(ledgerEntries.createdAt, ateUtc),
        ))
        .orderBy(asc(ledgerEntries.createdAt))
      : Promise.resolve([]),
    contaId
      ? db.select({ valorCents: ledgerEntries.valorCents })
        .from(ledgerEntries)
        .where(and(
          eq(ledgerEntries.contaId, contaId),
          lte(ledgerEntries.createdAt, new Date(deUtc.getTime() - 1)),
        ))
      : Promise.resolve([]),
  ]);

  const periodKeys = generatePeriodKeys(deStr, ateStr, agrupamento);
  const buckets = new Map<string, { entradas: number; saidas: number; saldoDelta: number }>();
  for (const key of periodKeys) buckets.set(key, { entradas: 0, saidas: 0, saldoDelta: 0 });

  let totalTaxasCents = 0;
  let volumeCents = 0;

  for (const tx of txs) {
    const key = periodKey(toSaoPauloShifted(tx.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) {
      if (tx.direcao === 'cash_in') bucket.entradas += tx.valorBaseCents;
      else bucket.saidas += tx.valorBaseCents + tx.taxaCents;
    }
    totalTaxasCents += tx.taxaCents;
    volumeCents += tx.valorBaseCents;
  }

  for (const entry of ledgerNoPeriodo) {
    const key = periodKey(toSaoPauloShifted(entry.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) bucket.saldoDelta += entry.valorCents;
  }

  const baseline = ledgerAntes.reduce((sum, e) => sum + e.valorCents, 0);

  let saldoAcumulado = baseline;
  const serie: RelatorioSeriePonto[] = periodKeys.map((key) => {
    const b = buckets.get(key)!;
    saldoAcumulado += b.saldoDelta;
    return { periodo: key, entradasCents: b.entradas, saidasCents: b.saidas, saldoCents: saldoAcumulado };
  });

  const totalTransacoes = txs.length;
  const ticketMedioCents = totalTransacoes > 0 ? Math.round(volumeCents / totalTransacoes) : 0;

  return { serie, totalTaxasCents, volumeCents, ticketMedioCents, totalTransacoes };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `corepack pnpm exec vitest run src/services/relatorios.test.ts`
Expected: all tests PASS (9 tests).

- [ ] **Step 5: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/services/relatorios.ts src/services/relatorios.test.ts
git commit -m "feat(relatorios): serviço de agregação de relatórios por período"
```

---

### Task 2: `GET /api/relatorios`

**Files:**
- Create: `app/api/relatorios/route.ts`
- Test: `app/api/relatorios/route.test.ts`

**Context:** Mirror `app/api/transacoes/route.ts` exactly for the auth/error-mapping shape. Query params: `de`, `ate` (yyyy-mm-dd, optional), `agrupamento` (one of `dia`/`semana`/`mes`, optional, default `dia`).

- [ ] **Step 1: Write the failing tests**

Create `app/api/relatorios/route.test.ts`:

```typescript
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes, ledgerEntries } from '@/src/db/schema';
import { GET } from './route';

describe('GET /api/relatorios', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://test/api/relatorios'));
    expect(res.status).toBe(401);
  });

  it('returns the report for the default 30-day window', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/relatorios'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.serie).toHaveLength(30);
    expect(body).toHaveProperty('totalTaxasCents');
    expect(body).toHaveProperty('volumeCents');
    expect(body).toHaveProperty('ticketMedioCents');
    expect(body).toHaveProperty('totalTransacoes');
  });

  it('applies de/ate/agrupamento filters', async () => {
    const { user, conta } = await createUser();
    sessionStore.userId = user.id;

    const [tx] = await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
      idempotencyKey: 'tx-1', createdAt: new Date('2026-06-02T12:00:00.000Z'),
    }).returning();
    await testDb.insert(ledgerEntries).values({
      contaId: conta.id, transacaoId: tx.id, categoria: 'bruto', valorCents: 9750,
      createdAt: tx.createdAt,
    });

    const res = await GET(new Request('http://test/api/relatorios?de=2026-06-01&ate=2026-06-02&agrupamento=dia'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.serie).toEqual([
      { periodo: '2026-06-01', entradasCents: 0, saidasCents: 0, saldoCents: 0 },
      { periodo: '2026-06-02', entradasCents: 10000, saidasCents: 0, saldoCents: 9750 },
    ]);
  });

  it('returns 400 for an invalid agrupamento', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/relatorios?agrupamento=ano'));
    expect(res.status).toBe(400);
  });

  it('returns 400 INVALID_PERIOD when ate is before de', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/relatorios?de=2026-06-10&ate=2026-06-01'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('INVALID_PERIOD');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `corepack pnpm exec vitest run app/api/relatorios/route.test.ts`
Expected: FAIL — `Cannot find module './route'`.

- [ ] **Step 3: Implement `app/api/relatorios/route.ts`**

```typescript
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { obterRelatorio, type Agrupamento } from '@/src/services/relatorios';
import { DomainError } from '@/src/lib/errors';

const AGRUPAMENTOS = new Set(['dia', 'semana', 'mes']);

export async function GET(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const url = new URL(req.url);
  const de = url.searchParams.get('de') ?? undefined;
  const ate = url.searchParams.get('ate') ?? undefined;
  const agrupamento = url.searchParams.get('agrupamento');

  if (agrupamento !== null && !AGRUPAMENTOS.has(agrupamento)) {
    return NextResponse.json({ error: 'agrupamento inválido' }, { status: 400 });
  }

  try {
    const result = await obterRelatorio(db, userId, {
      de, ate, agrupamento: (agrupamento ?? undefined) as Agrupamento | undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `corepack pnpm exec vitest run app/api/relatorios/route.test.ts`
Expected: all 5 tests PASS.

- [ ] **Step 5: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add app/api/relatorios/route.ts app/api/relatorios/route.test.ts
git commit -m "feat(api): GET /api/relatorios retorna série agregada por período"
```

---

### Task 3: Tela `/app/relatorios` — gráficos SVG e cards de resumo

**Files:**
- Create: `app/app/relatorios/charts.tsx`
- Create: `app/app/relatorios/page.tsx`

**Context:** This task has no automated tests (it's a client UI page, consistent with `app/app/extrato/page.tsx` which also has no test file — verification is via `tsc` + manual dev-server check). Follow the established states pattern from `app/app/extrato/page.tsx`: loading / error-with-retry / empty / content. Use `formatBRL` from `@/src/domain/money`. Palette per spec §13: success `#0a9a5a`, erro `#dc2626`, primária `#0b3d91`.

- [ ] **Step 1: Create the chart components**

Create `app/app/relatorios/charts.tsx`:

```tsx
import { formatBRL } from '@/src/domain/money';

export interface SeriePonto {
  periodo: string;
  entradasCents: number;
  saidasCents: number;
  saldoCents: number;
}

const CHART_HEIGHT = 160;
const BAR_GROUP_WIDTH = 32;
const BAR_WIDTH = 12;
const AXIS_PADDING = 20;

export function EntradasSaidasChart({ serie }: { serie: SeriePonto[] }) {
  const max = Math.max(1, ...serie.flatMap((p) => [p.entradasCents, p.saidasCents]));
  const width = Math.max(serie.length * BAR_GROUP_WIDTH, 320);
  const usableHeight = CHART_HEIGHT - AXIS_PADDING;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${CHART_HEIGHT}`} className="h-40 w-full" role="img" aria-labelledby="entradas-saidas-title">
        <title id="entradas-saidas-title">Entradas e saídas por período</title>
        {serie.map((p, i) => {
          const x = i * BAR_GROUP_WIDTH;
          const hEntrada = (p.entradasCents / max) * usableHeight;
          const hSaida = (p.saidasCents / max) * usableHeight;
          return (
            <g key={p.periodo}>
              <rect x={x + 2} y={CHART_HEIGHT - AXIS_PADDING - hEntrada} width={BAR_WIDTH} height={hEntrada} fill="#0a9a5a" />
              <rect x={x + 2 + BAR_WIDTH + 2} y={CHART_HEIGHT - AXIS_PADDING - hSaida} width={BAR_WIDTH} height={hSaida} fill="#dc2626" />
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span aria-hidden className="inline-block size-2 rounded-full" style={{ backgroundColor: '#0a9a5a' }} />
          Entradas
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="inline-block size-2 rounded-full" style={{ backgroundColor: '#dc2626' }} />
          Saídas
        </span>
      </div>
      <table className="sr-only">
        <caption>Entradas e saídas por período</caption>
        <thead>
          <tr><th scope="col">Período</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr>
        </thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}>
              <td>{p.periodo}</td>
              <td>{formatBRL(p.entradasCents)}</td>
              <td>{formatBRL(p.saidasCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SaldoChart({ serie }: { serie: SeriePonto[] }) {
  const values = serie.map((p) => p.saldoCents);
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const width = Math.max(serie.length * 24, 320);
  const height = 120;
  const padding = 8;

  const points = serie.map((p, i) => {
    const x = serie.length > 1 ? (i / (serie.length - 1)) * (width - padding * 2) + padding : width / 2;
    const y = height - padding - ((p.saldoCents - min) / range) * (height - padding * 2);
    return `${x},${y}`;
  }).join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-32 w-full" role="img" aria-labelledby="saldo-title">
        <title id="saldo-title">Saldo ao longo do tempo</title>
        <polyline points={points} fill="none" stroke="#0b3d91" strokeWidth={2} />
      </svg>
      <table className="sr-only">
        <caption>Saldo ao longo do tempo</caption>
        <thead><tr><th scope="col">Período</th><th scope="col">Saldo</th></tr></thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}><td>{p.periodo}</td><td>{formatBRL(p.saldoCents)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 2: Create the page**

Create `app/app/relatorios/page.tsx`:

```tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import { formatBRL } from '@/src/domain/money';
import { EntradasSaidasChart, SaldoChart, type SeriePonto } from './charts';

interface RelatorioResultado {
  serie: SeriePonto[];
  totalTaxasCents: number;
  volumeCents: number;
  ticketMedioCents: number;
  totalTransacoes: number;
}

export default function RelatoriosPage() {
  const [data, setData] = useState<RelatorioResultado | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [agrupamento, setAgrupamento] = useState('dia');
  const [periodoError, setPeriodoError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (de && ate && de > ate) {
      setPeriodoError('O período final não pode ser anterior ao inicial.');
      setLoading(false);
      return;
    }
    setPeriodoError(null);
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ agrupamento });
    if (de) params.set('de', de);
    if (ate) params.set('ate', ate);

    try {
      const res = await fetch(`/api/relatorios?${params}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erro ao carregar os relatórios.');
        return;
      }
      setData(await res.json());
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [de, ate, agrupamento]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-bold">Relatórios</h1>

      <div className="mt-4 flex flex-wrap gap-3 rounded-lg border bg-card p-4">
        <div className="space-y-1">
          <label htmlFor="rel-de" className="text-xs text-muted-foreground">De</label>
          <input id="rel-de" type="date" value={de} onChange={(e) => setDe(e.target.value)}
                 className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="rel-ate" className="text-xs text-muted-foreground">Até</label>
          <input id="rel-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)}
                 className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="rel-agrupamento" className="text-xs text-muted-foreground">Agrupar por</label>
          <select id="rel-agrupamento" value={agrupamento} onChange={(e) => setAgrupamento(e.target.value)}
                  className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="dia">Dia</option>
            <option value="semana">Semana</option>
            <option value="mes">Mês</option>
          </select>
        </div>
      </div>
      {periodoError && <p role="alert" className="mt-2 text-sm text-destructive">{periodoError}</p>}

      <div className="mt-4 space-y-4">
        {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}

        {!loading && error && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={fetchData} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
          </div>
        )}

        {!loading && !error && data && data.totalTransacoes === 0 && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-muted-foreground">Nenhuma transação neste período.</p>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border bg-card p-4">
                <p className="text-xs text-muted-foreground">Volume movimentado</p>
                <p className="text-lg font-semibold">{formatBRL(data.volumeCents)}</p>
              </div>
              <div className="rounded-lg border bg-card p-4">
                <p className="text-xs text-muted-foreground">Taxas pagas</p>
                <p className="text-lg font-semibold">{formatBRL(data.totalTaxasCents)}</p>
              </div>
              <div className="rounded-lg border bg-card p-4">
                <p className="text-xs text-muted-foreground">Ticket médio</p>
                <p className="text-lg font-semibold">{formatBRL(data.ticketMedioCents)}</p>
              </div>
            </div>

            <div className="rounded-lg border bg-card p-4">
              <h2 className="text-sm font-medium">Entradas × saídas</h2>
              <EntradasSaidasChart serie={data.serie} />
            </div>

            <div className="rounded-lg border bg-card p-4">
              <h2 className="text-sm font-medium">Saldo ao longo do tempo</h2>
              <SaldoChart serie={data.serie} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Manual smoke check**

Run: `corepack pnpm dev` (or reuse a running dev server), then visit `/app/relatorios` while logged in. Confirm:
- Filters render and changing them re-fetches.
- Summary cards show formatted BRL values.
- Both charts render without console errors (check with an account that has at least one completed transaction from Plano 4/5 testing).
- Empty period (e.g. far future `de`/`ate`) shows "Nenhuma transação neste período."

Stop the dev server afterwards if you started one.

- [ ] **Step 5: Commit**

```bash
git add app/app/relatorios/charts.tsx app/app/relatorios/page.tsx
git commit -m "feat(ui): tela de relatórios em /app/relatorios com gráficos e resumo"
```

---

### Task 4: Link no dashboard

**Files:**
- Modify: `app/app/page.tsx`

**Context:** Follow the exact pattern used for the "Extrato" link added in Plano 5 (a `Link` block with an icon, title, and subtitle). Add a `BarChart3` icon import from `lucide-react`.

- [ ] **Step 1: Add the import and the link**

In `app/app/page.tsx`, change the import line:

```tsx
import { ArrowDownLeft, ArrowUpRight, Receipt, BarChart3 } from 'lucide-react';
```

Then add a new `Link` block immediately after the existing "Extrato" link (before the closing `</main>`):

```tsx
      <Link
        href="/app/relatorios"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <BarChart3 className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Relatórios</p>
          <p className="text-sm text-muted-foreground">Entradas, saídas e saldo no tempo</p>
        </div>
      </Link>
```

- [ ] **Step 2: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat(ui): dashboard link to /app/relatorios"
```

---

### Task 5: Verificação final

**Files:** none (verification only)

- [ ] **Step 1: Run full test suite**

Run: `corepack pnpm test`
Expected: all tests pass (136 existing + 9 from Task 1 + 5 from Task 2 = 150).

- [ ] **Step 2: Run coverage**

Run: `corepack pnpm test:cov`
Expected: coverage stays at or above the Plano 5 baseline (89.66% statements / 81.57% branches / 86.31% functions / 94.26% lines). `src/services/relatorios.ts` and `app/api/relatorios/route.ts` are fully covered by Tasks 1-2's tests; `app/app/relatorios/*.tsx` (client components) are not covered by Vitest (consistent with `app/app/extrato/*.tsx` — verified manually in Task 3).

- [ ] **Step 3: Final type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Dispatch a final whole-implementation code reviewer subagent**

Review Tasks 1-4 as a whole, focusing on:
- Query param names match between `app/app/relatorios/page.tsx` and `app/api/relatorios/route.ts` (`de`, `ate`, `agrupamento`).
- `DomainError` → HTTP error code handling in `app/api/relatorios/route.ts` is consistent with `app/api/transacoes/route.ts`.
- `src/services/relatorios.ts`'s São Paulo date-bucketing logic is correct and matches the established fixed-offset convention (no `Intl`/timezone-DB dependency).
- No SQL injection, missing auth, or cross-user data leakage (`userId`/`contaId` scoping).
- Chart components in `app/app/relatorios/charts.tsx` are accessible (table fallback, `role="img"`, `<title>`).

- [ ] **Step 5: Final commit if fixes are made**

If the reviewer finds fixable issues, fix them, re-run `corepack pnpm test && corepack pnpm exec tsc --noEmit`, and commit.

---

## Fora deste plano (Pós-implementação)

- **Exportar período em CSV/PDF** (mencionado em §12.6 e §12.5): deferred consistently with Plano 5's decision — needs a dedicated export pipeline (async generation for large ranges per §12.5's "casos de borda"), out of scope here.
- **Gráficos com biblioteca dedicada** (recharts/visx): the hand-rolled SVG charts are sufficient for the two simple visualizations required by §12.6 (MVP). If future reports need interactivity (tooltips, zoom), revisit then.
- **Comparação entre períodos** (ex.: "vs mês anterior"): not in spec §12.6, would be a future enhancement.
