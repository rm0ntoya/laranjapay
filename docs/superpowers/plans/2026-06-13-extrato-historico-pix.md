# Extrato (Histórico de Transações PIX) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar `/app/extrato` (histórico paginado e filtrável de transações) e `/app/extrato/[id]` (detalhe de uma transação), com as APIs `GET /api/transacoes` e `GET /api/transacoes/:id` que as alimentam.

**Architecture:** Camada de serviço `src/services/extrato.ts` com `listarTransacoes` (paginação offset/limit + filtros: direção, estado, período, busca por contraparte) e `obterTransacao` (detalhe com checagem de propriedade), ambos consultando a tabela `transacoes` (índice `tx_user_idx` em `(userId, createdAt)`). Duas rotas REST finas mapeiam erros de domínio para HTTP. Duas páginas client-side em Next.js consomem essas rotas, com estados de carregando/vazio/erro e paginação "carregar mais".

**Tech Stack:** Next.js 16 (App Router, route handlers), Drizzle ORM (Postgres), Vitest, React (client components), Tailwind (classes já usadas no projeto).

---

## Spec coberto (§12.5 Extrato)

- ✅ Lista cronológica paginada (offset/limit, "carregar mais").
- ✅ Filtros: tipo (cash_in/cash_out), status (estado), período (de/ate), busca por contraparte.
- ✅ Cada linha: data/hora (America/Sao_Paulo), tipo, contraparte, bruto · taxa · líquido, status (badge).
- ✅ Detalhe (`/app/extrato/:id`): todos os campos armazenados + bspayRef como referência do provedor.
- ✅ Estados: carregando, vazio, erro.
- ✅ Validação de borda: período custom inválido (fim < início) — validado no cliente e no serviço.

## Fora deste plano (Pós-implementação)

- **Exportar CSV/PDF** e geração assíncrona para exportações grandes — requer fila/worker, fica para plano futuro de Relatórios (§12.6), que provavelmente reutiliza `listarTransacoes`.
- **Comprovante (PDF/imagem) para baixar/compartilhar** — requer geração de documento; não há campo `endToEnd` no schema atual (gap vs. spec). Plano futuro deve decidir se adiciona `endToEnd` ao schema do `transacoes` ou deriva de `bspayRef`.
- **Busca por valor** (spec menciona "busca por valor/descrição/contraparte") — este plano implementa busca por contraparte apenas (campo de texto já indexável via `ilike`); busca por valor exigiria parsing adicional e fica fora do MVP.

---

## Task 1: Serviço `extrato` — listagem paginada/filtrável e detalhe

**Files:**
- Create: `src/services/extrato.ts`
- Test: `src/services/extrato.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/services/extrato.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes } from '@/src/db/schema';
import { listarTransacoes, obterTransacao } from './extrato';
import { DomainError } from '@/src/lib/errors';

async function inserirTx(userId: string, overrides: Partial<typeof transacoes.$inferInsert> = {}) {
  const [tx] = await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoBspayCents: 0,
    liquidoCents: 9750,
    contraparte: 'Fulano',
    idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  }).returning();
  return tx;
}

describe('listarTransacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lists only the user own transactions, newest first, with total/hasMore', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();

    const t1 = await inserirTx(user.id, { createdAt: new Date('2026-01-01T10:00:00Z') });
    const t2 = await inserirTx(user.id, { createdAt: new Date('2026-01-02T10:00:00Z') });
    await inserirTx(other.id, { createdAt: new Date('2026-01-03T10:00:00Z') });

    const result = await listarTransacoes(testDb, user.id, { limit: 1 });

    expect(result.total).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe(t2.id);
    expect(result.hasMore).toBe(true);

    const page2 = await listarTransacoes(testDb, user.id, { limit: 1, offset: 1 });
    expect(page2.items[0].id).toBe(t1.id);
    expect(page2.hasMore).toBe(false);
  });

  it('filters by direcao and estado', async () => {
    const { user } = await createUser();
    await inserirTx(user.id, { direcao: 'cash_in', estado: 'completed' });
    await inserirTx(user.id, { direcao: 'cash_out', estado: 'failed' });

    const cashOut = await listarTransacoes(testDb, user.id, { direcao: 'cash_out' });
    expect(cashOut.items).toHaveLength(1);
    expect(cashOut.items[0].direcao).toBe('cash_out');

    const failed = await listarTransacoes(testDb, user.id, { estado: 'failed' });
    expect(failed.items).toHaveLength(1);
    expect(failed.items[0].estado).toBe('failed');
  });

  it('filters by period (de/ate) and busca (contraparte)', async () => {
    const { user } = await createUser();
    await inserirTx(user.id, { contraparte: 'Maria Silva', createdAt: new Date('2026-01-05T10:00:00Z') });
    await inserirTx(user.id, { contraparte: 'João Souza', createdAt: new Date('2026-02-10T10:00:00Z') });

    const jan = await listarTransacoes(testDb, user.id, { de: '2026-01-01', ate: '2026-01-31' });
    expect(jan.items).toHaveLength(1);
    expect(jan.items[0].contraparte).toBe('Maria Silva');

    const busca = await listarTransacoes(testDb, user.id, { busca: 'joão' });
    expect(busca.items).toHaveLength(1);
    expect(busca.items[0].contraparte).toBe('João Souza');
  });

  it('throws INVALID_PERIOD when ate is before de', async () => {
    const { user } = await createUser();
    await expect(listarTransacoes(testDb, user.id, { de: '2026-02-01', ate: '2026-01-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });

  it('throws INVALID_PAGINATION for out-of-range limit/offset', async () => {
    const { user } = await createUser();
    await expect(listarTransacoes(testDb, user.id, { limit: 0 }))
      .rejects.toMatchObject({ code: 'INVALID_PAGINATION' });
    await expect(listarTransacoes(testDb, user.id, { limit: 101 }))
      .rejects.toMatchObject({ code: 'INVALID_PAGINATION' });
    await expect(listarTransacoes(testDb, user.id, { offset: -1 }))
      .rejects.toMatchObject({ code: 'INVALID_PAGINATION' });
  });
});

describe('obterTransacao', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns the transaction when owned by user', async () => {
    const { user } = await createUser();
    const tx = await inserirTx(user.id);

    const found = await obterTransacao(testDb, user.id, tx.id);
    expect(found?.id).toBe(tx.id);
  });

  it('returns null when transaction belongs to another user', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const tx = await inserirTx(other.id);

    expect(await obterTransacao(testDb, user.id, tx.id)).toBeNull();
  });

  it('returns null for a malformed id without hitting the database', async () => {
    const { user } = await createUser();
    expect(await obterTransacao(testDb, user.id, 'not-a-uuid')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `corepack pnpm exec vitest run src/services/extrato.test.ts`
Expected: FAIL — `Cannot find module './extrato'`

- [ ] **Step 3: Write implementation**

```typescript
// src/services/extrato.ts
import { and, desc, eq, gte, lte, ilike, sql } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { transacoes, type Transacao } from '@/src/db/schema';
import { DomainError } from '@/src/lib/errors';

export interface ListarTransacoesFiltros {
  direcao?: Transacao['direcao'];
  estado?: Transacao['estado'];
  de?: string; // yyyy-mm-dd, início do dia em UTC
  ate?: string; // yyyy-mm-dd, fim do dia em UTC
  busca?: string; // busca por contraparte (ilike)
  limit?: number;
  offset?: number;
}

export interface ListarTransacoesResultado {
  items: Transacao[];
  total: number;
  hasMore: boolean;
}

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listarTransacoes(
  db: DB, userId: string, filtros: ListarTransacoesFiltros = {},
): Promise<ListarTransacoesResultado> {
  const limit = filtros.limit ?? LIMITE_PADRAO;
  const offset = filtros.offset ?? 0;
  if (!Number.isInteger(limit) || limit <= 0 || limit > LIMITE_MAXIMO || !Number.isInteger(offset) || offset < 0) {
    throw new DomainError('paginação inválida', 'INVALID_PAGINATION');
  }

  let de: Date | undefined;
  let ate: Date | undefined;
  if (filtros.de !== undefined) {
    de = new Date(`${filtros.de}T00:00:00.000Z`);
    if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');
  }
  if (filtros.ate !== undefined) {
    ate = new Date(`${filtros.ate}T23:59:59.999Z`);
    if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');
  }
  if (de && ate && de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  const condicoes = [eq(transacoes.userId, userId)];
  if (filtros.direcao) condicoes.push(eq(transacoes.direcao, filtros.direcao));
  if (filtros.estado) condicoes.push(eq(transacoes.estado, filtros.estado));
  if (de) condicoes.push(gte(transacoes.createdAt, de));
  if (ate) condicoes.push(lte(transacoes.createdAt, ate));
  if (filtros.busca) condicoes.push(ilike(transacoes.contraparte, `%${filtros.busca}%`));

  const where = and(...condicoes);

  const [items, totalResult] = await Promise.all([
    db.select().from(transacoes).where(where).orderBy(desc(transacoes.createdAt)).limit(limit).offset(offset),
    db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(transacoes).where(where),
  ]);

  const total = totalResult[0]?.total ?? 0;
  return { items, total, hasMore: offset + items.length < total };
}

export async function obterTransacao(db: DB, userId: string, id: string): Promise<Transacao | null> {
  if (!UUID_RE.test(id)) return null;
  const [tx] = await db.select().from(transacoes)
    .where(and(eq(transacoes.userId, userId), eq(transacoes.id, id)));
  return tx ?? null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `corepack pnpm exec vitest run src/services/extrato.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 5: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 6: Commit**

```bash
git add src/services/extrato.ts src/services/extrato.test.ts
git commit -m "feat(extrato): serviço de listagem paginada/filtrável e detalhe de transações"
```

---

## Task 2: `GET /api/transacoes` — lista paginada/filtrável

**Files:**
- Create: `app/api/transacoes/route.ts`
- Test: `app/api/transacoes/route.test.ts`

**Context:** Segue exatamente o padrão de `app/api/conta/route.ts` (auth via `requireUserId`, 401 se ausente). Query params: `direcao`, `estado`, `de`, `ate`, `busca`, `limit`, `offset`. `direcao`/`estado` inválidos retornam 400 antes de chamar o serviço (evita erro de tipo no Postgres). Demais `DomainError` (período/paginação inválidos) do serviço retornam 400 com `{error, code}`.

- [ ] **Step 1: Write the failing test**

```typescript
// app/api/transacoes/route.test.ts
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
import { transacoes } from '@/src/db/schema';
import { GET } from './route';

async function inserirTx(userId: string, overrides: Partial<typeof transacoes.$inferInsert> = {}) {
  await testDb.insert(transacoes).values({
    userId, direcao: 'cash_in', estado: 'completed',
    valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
    contraparte: 'Fulano', idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  });
}

describe('GET /api/transacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://test/api/transacoes'));
    expect(res.status).toBe(401);
  });

  it('returns paginated transactions for the authenticated user', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    await inserirTx(user.id, { direcao: 'cash_in' });
    await inserirTx(user.id, { direcao: 'cash_out' });

    const res = await GET(new Request('http://test/api/transacoes?limit=1'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.total).toBe(2);
    expect(body.hasMore).toBe(true);
  });

  it('filters by direcao', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    await inserirTx(user.id, { direcao: 'cash_in' });
    await inserirTx(user.id, { direcao: 'cash_out' });

    const res = await GET(new Request('http://test/api/transacoes?direcao=cash_out'));
    const body = await res.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0].direcao).toBe('cash_out');
  });

  it('returns 400 for an invalid direcao', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/transacoes?direcao=invalid'));
    expect(res.status).toBe(400);
  });

  it('returns 400 when ate is before de', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/transacoes?de=2026-02-01&ate=2026-01-01'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('INVALID_PERIOD');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `corepack pnpm exec vitest run app/api/transacoes/route.test.ts`
Expected: FAIL — `Cannot find module './route'`

- [ ] **Step 3: Write implementation**

```typescript
// app/api/transacoes/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { listarTransacoes } from '@/src/services/extrato';
import { DomainError } from '@/src/lib/errors';
import type { Transacao } from '@/src/db/schema';

const DIRECOES = new Set(['cash_in', 'cash_out']);
const ESTADOS = new Set([
  'pending_payment', 'processing', 'confirmed', 'completed', 'failed', 'rejected', 'expired',
]);

export async function GET(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const url = new URL(req.url);
  const direcao = url.searchParams.get('direcao');
  const estado = url.searchParams.get('estado');
  const de = url.searchParams.get('de') ?? undefined;
  const ate = url.searchParams.get('ate') ?? undefined;
  const busca = url.searchParams.get('busca') ?? undefined;
  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');

  if (direcao !== null && !DIRECOES.has(direcao)) {
    return NextResponse.json({ error: 'direção inválida' }, { status: 400 });
  }
  if (estado !== null && !ESTADOS.has(estado)) {
    return NextResponse.json({ error: 'estado inválido' }, { status: 400 });
  }

  try {
    const result = await listarTransacoes(db, userId, {
      direcao: (direcao ?? undefined) as Transacao['direcao'] | undefined,
      estado: (estado ?? undefined) as Transacao['estado'] | undefined,
      de, ate, busca,
      limit: limitParam ? Number(limitParam) : undefined,
      offset: offsetParam ? Number(offsetParam) : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `corepack pnpm exec vitest run app/api/transacoes/route.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 5: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 6: Commit**

```bash
git add app/api/transacoes/route.ts app/api/transacoes/route.test.ts
git commit -m "feat(api): GET /api/transacoes lista histórico paginado e filtrável"
```

---

## Task 3: `GET /api/transacoes/:id` — detalhe de uma transação

**Files:**
- Create: `app/api/transacoes/[id]/route.ts`
- Test: `app/api/transacoes/[id]/route.test.ts`

**Context:** Next.js 16 usa `params` assíncrono em route handlers de rota dinâmica: `{ params }: { params: Promise<{ id: string }> }`. 404 se a transação não existe OU não pertence ao usuário autenticado (mesma resposta para ambos os casos — não revela existência de transações de terceiros).

- [ ] **Step 1: Write the failing test**

```typescript
// app/api/transacoes/[id]/route.test.ts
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
import { transacoes } from '@/src/db/schema';
import { GET } from './route';

describe('GET /api/transacoes/:id', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://test/api/transacoes/x'), { params: Promise.resolve({ id: 'x' }) });
    expect(res.status).toBe(401);
  });

  it('returns the transaction when owned by the user', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;
    const [tx] = await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
      contraparte: 'Fulano', idempotencyKey: 'tx-detail-1',
    }).returning();

    const res = await GET(new Request(`http://test/api/transacoes/${tx.id}`), { params: Promise.resolve({ id: tx.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(tx.id);
    expect(body.liquidoCents).toBe(9750);
  });

  it('returns 404 when the transaction does not exist', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/transacoes/00000000-0000-0000-0000-000000000000'), {
      params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000000' }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 404 when the transaction belongs to another user', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    sessionStore.userId = user.id;
    const [tx] = await testDb.insert(transacoes).values({
      userId: other.id, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
      contraparte: 'Fulano', idempotencyKey: 'tx-detail-2',
    }).returning();

    const res = await GET(new Request(`http://test/api/transacoes/${tx.id}`), { params: Promise.resolve({ id: tx.id }) });
    expect(res.status).toBe(404);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `corepack pnpm exec vitest run "app/api/transacoes/[id]/route.test.ts"`
Expected: FAIL — `Cannot find module './route'`

- [ ] **Step 3: Write implementation**

```typescript
// app/api/transacoes/[id]/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { obterTransacao } from '@/src/services/extrato';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  const tx = await obterTransacao(db, userId, id);
  if (!tx) return NextResponse.json({ error: 'transação não encontrada' }, { status: 404 });

  return NextResponse.json(tx);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `corepack pnpm exec vitest run "app/api/transacoes/[id]/route.test.ts"`
Expected: PASS (4 tests)

- [ ] **Step 5: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 6: Commit**

```bash
git add "app/api/transacoes/[id]/route.ts" "app/api/transacoes/[id]/route.test.ts"
git commit -m "feat(api): GET /api/transacoes/:id retorna o detalhe de uma transação"
```

---

## Task 4: UI `/app/extrato` — lista com filtros e paginação

**Files:**
- Create: `app/app/extrato/page.tsx`

**Context:** Client component. Consome `GET /api/transacoes`. Estados: carregando (skeleton/texto), vazio (sem resultados para o filtro), erro (com botão "tentar novamente"), e "carregar mais" enquanto `hasMore`. Filtros: tipo (select: todos/entrada/saída), status (select com todos os `estado`), período (`de`/`ate`, validados — fim < início mostra erro sem disparar fetch), busca por contraparte (submit em form). Cada linha mostra data/hora em `America/Sao_Paulo`, tipo, contraparte, bruto · taxa · líquido, badge de status, e link para `/app/extrato/[id]`. Não há componentes de tabela prontos no projeto — usar lista de cards (`<ul>`/`<li>` com classes `border`/`bg-card`), seguindo o padrão visual de `app/app/page.tsx` e `app/app/enviar/page.tsx`.

- [ ] **Step 1: Write the page**

```tsx
// app/app/extrato/page.tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatBRL } from '@/src/domain/money';

type Direcao = 'cash_in' | 'cash_out';
type Estado = 'pending_payment' | 'processing' | 'confirmed' | 'completed' | 'failed' | 'rejected' | 'expired';

interface TransacaoItem {
  id: string;
  direcao: Direcao;
  estado: Estado;
  valorBaseCents: number;
  taxaCents: number;
  liquidoCents: number;
  contraparte: string | null;
  createdAt: string;
}

const DIRECAO_LABELS: Record<Direcao, string> = {
  cash_in: 'Entrada',
  cash_out: 'Saída',
};

const ESTADO_LABELS: Record<Estado, string> = {
  pending_payment: 'Pendente',
  processing: 'Processando',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  failed: 'Falhou',
  rejected: 'Rejeitado',
  expired: 'Expirado',
};

const ESTADO_BADGE_CLASS: Record<Estado, string> = {
  pending_payment: 'bg-warning/20 text-warning',
  processing: 'bg-warning/20 text-warning',
  confirmed: 'bg-success/20 text-success',
  completed: 'bg-success/20 text-success',
  failed: 'bg-destructive/20 text-destructive',
  rejected: 'bg-destructive/20 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

const LIMIT = 20;

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export default function ExtratoPage() {
  const [items, setItems] = useState<TransacaoItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [direcao, setDirecao] = useState('');
  const [estado, setEstado] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [busca, setBusca] = useState('');
  const [buscaInput, setBuscaInput] = useState('');
  const [periodoError, setPeriodoError] = useState<string | null>(null);

  const fetchPage = useCallback(async (offset: number, append: boolean) => {
    if (de && ate && de > ate) {
      setPeriodoError('O período final não pode ser anterior ao inicial.');
      setLoading(false);
      return;
    }
    setPeriodoError(null);
    if (append) setLoadingMore(true); else setLoading(true);
    setError(null);

    const params = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
    if (direcao) params.set('direcao', direcao);
    if (estado) params.set('estado', estado);
    if (de) params.set('de', de);
    if (ate) params.set('ate', ate);
    if (busca) params.set('busca', busca);

    try {
      const res = await fetch(`/api/transacoes?${params}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erro ao carregar o extrato.');
        return;
      }
      const j = await res.json();
      setItems((prev) => (append ? [...prev, ...j.items] : j.items));
      setTotal(j.total);
      setHasMore(j.hasMore);
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [direcao, estado, de, ate, busca]);

  useEffect(() => { fetchPage(0, false); }, [fetchPage]);

  function onSubmitBusca(e: React.FormEvent) {
    e.preventDefault();
    setBusca(buscaInput.trim());
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-bold">Extrato</h1>

      <div className="mt-4 space-y-3 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1">
            <label htmlFor="filtro-tipo" className="text-xs text-muted-foreground">Tipo</label>
            <select id="filtro-tipo" value={direcao} onChange={(e) => setDirecao(e.target.value)}
                    className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Todos</option>
              <option value="cash_in">Entrada</option>
              <option value="cash_out">Saída</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="filtro-status" className="text-xs text-muted-foreground">Status</label>
            <select id="filtro-status" value={estado} onChange={(e) => setEstado(e.target.value)}
                    className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Todos</option>
              {Object.entries(ESTADO_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="filtro-de" className="text-xs text-muted-foreground">De</label>
            <input id="filtro-de" type="date" value={de} onChange={(e) => setDe(e.target.value)}
                   className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="filtro-ate" className="text-xs text-muted-foreground">Até</label>
            <input id="filtro-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)}
                   className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
        </div>
        <form onSubmit={onSubmitBusca} className="flex gap-2">
          <input value={buscaInput} onChange={(e) => setBuscaInput(e.target.value)}
                 placeholder="Buscar por contraparte"
                 className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
          <button type="submit" className="rounded-md border bg-secondary px-4 text-sm">Buscar</button>
        </form>
        {periodoError && <p role="alert" className="text-sm text-destructive">{periodoError}</p>}
      </div>

      <div className="mt-4 space-y-2">
        {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}

        {!loading && error && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={() => fetchPage(0, false)} className="mt-2 text-sm text-primary underline">
              Tentar novamente
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-muted-foreground">Nenhuma transação encontrada para este filtro.</p>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <p className="text-xs text-muted-foreground">{total} transaç{total === 1 ? 'ão' : 'ões'}</p>
            <ul className="space-y-2">
              {items.map((tx) => (
                <li key={tx.id}>
                  <Link href={`/app/extrato/${tx.id}`}
                        className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent">
                    <div>
                      <p className="font-medium">{tx.contraparte ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(tx.createdAt)} · {DIRECAO_LABELS[tx.direcao]}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Bruto {formatBRL(tx.valorBaseCents)} · Taxa {formatBRL(tx.taxaCents)} · Líquido {formatBRL(tx.liquidoCents)}
                      </p>
                    </div>
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${ESTADO_BADGE_CLASS[tx.estado]}`}>
                      {ESTADO_LABELS[tx.estado]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {hasMore && (
              <button onClick={() => fetchPage(items.length, true)} disabled={loadingMore}
                      className="w-full rounded-md border bg-secondary py-2 text-sm">
                {loadingMore ? 'Carregando...' : 'Carregar mais'}
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add app/app/extrato/page.tsx
git commit -m "feat(ui): tela de extrato em /app/extrato com filtros e paginação"
```

---

## Task 5: UI `/app/extrato/[id]` — detalhe da transação

**Files:**
- Create: `app/app/extrato/[id]/page.tsx`

**Context:** Client component. Em Next.js 16, `params` em componentes de página de rota dinâmica também é uma Promise — usar `useParams()` do `next/navigation` (já assíncrono no client, sem necessidade de `await`). Estados: carregando, erro (404 → "transação não encontrada" com link de volta; outros erros → mensagem + tentar novamente). Mostra todos os campos armazenados: id, tipo, status (badge), bruto/taxa/custo bspay/líquido, contraparte, referência do provedor (`bspayRef`), data/hora.

- [ ] **Step 1: Write the page**

```tsx
// app/app/extrato/[id]/page.tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatBRL } from '@/src/domain/money';

type Direcao = 'cash_in' | 'cash_out';
type Estado = 'pending_payment' | 'processing' | 'confirmed' | 'completed' | 'failed' | 'rejected' | 'expired';

interface TransacaoDetalhe {
  id: string;
  direcao: Direcao;
  estado: Estado;
  valorBaseCents: number;
  taxaCents: number;
  custoBspayCents: number;
  liquidoCents: number;
  contraparte: string | null;
  bspayRef: string | null;
  createdAt: string;
}

const DIRECAO_LABELS: Record<Direcao, string> = {
  cash_in: 'Entrada',
  cash_out: 'Saída',
};

const ESTADO_LABELS: Record<Estado, string> = {
  pending_payment: 'Pendente',
  processing: 'Processando',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  failed: 'Falhou',
  rejected: 'Rejeitado',
  expired: 'Expirado',
};

const ESTADO_BADGE_CLASS: Record<Estado, string> = {
  pending_payment: 'bg-warning/20 text-warning',
  processing: 'bg-warning/20 text-warning',
  confirmed: 'bg-success/20 text-success',
  completed: 'bg-success/20 text-success',
  failed: 'bg-destructive/20 text-destructive',
  rejected: 'bg-destructive/20 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export default function ExtratoDetalhePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [tx, setTx] = useState<TransacaoDetalhe | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTx = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await fetch(`/api/transacoes/${id}`);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erro ao carregar a transação.');
        return;
      }
      setTx(await res.json());
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchTx(); }, [fetchTx]);

  return (
    <main className="mx-auto max-w-md p-6">
      <Link href="/app/extrato" className="text-sm text-primary underline">← Voltar ao extrato</Link>
      <h1 className="mt-2 text-2xl font-bold">Detalhe da transação</h1>

      {loading && <p className="mt-4 text-sm text-muted-foreground">Carregando...</p>}

      {!loading && notFound && (
        <div className="mt-4 rounded-lg border bg-card p-4 text-center">
          <p className="text-sm text-muted-foreground">Transação não encontrada.</p>
        </div>
      )}

      {!loading && !notFound && error && (
        <div className="mt-4 rounded-lg border bg-card p-4 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <button onClick={fetchTx} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
        </div>
      )}

      {!loading && !notFound && !error && tx && (
        <div className="mt-4 space-y-2 rounded-lg border bg-card p-6">
          <div className="flex items-center justify-between">
            <p className="font-medium">{tx.contraparte ?? '—'}</p>
            <span className={`rounded-full px-2 py-1 text-xs font-medium ${ESTADO_BADGE_CLASS[tx.estado]}`}>
              {ESTADO_LABELS[tx.estado]}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{formatDateTime(tx.createdAt)} · {DIRECAO_LABELS[tx.direcao]}</p>
          <hr className="my-2" />
          <p><span className="text-muted-foreground">Valor bruto:</span> {formatBRL(tx.valorBaseCents)}</p>
          <p><span className="text-muted-foreground">Taxa:</span> {formatBRL(tx.taxaCents)}</p>
          <p><span className="text-muted-foreground">Valor líquido:</span> {formatBRL(tx.liquidoCents)}</p>
          <hr className="my-2" />
          <p className="text-xs text-muted-foreground">ID da transação: {tx.id}</p>
          {tx.bspayRef && <p className="text-xs text-muted-foreground">Referência do provedor: {tx.bspayRef}</p>}
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 2: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add "app/app/extrato/[id]/page.tsx"
git commit -m "feat(ui): tela de detalhe da transação em /app/extrato/[id]"
```

---

## Task 6: Link do dashboard para `/app/extrato`

**Files:**
- Modify: `app/app/page.tsx`

**Context:** `app/app/page.tsx` já tem dois cards (Receber, Enviar) usando ícones do `lucide-react`. Adicionar um terceiro card linkando para `/app/extrato`, usando o ícone `Receipt`.

- [ ] **Step 1: Edit the file**

Add `Receipt` to the `lucide-react` import (line 2):

```tsx
import { ArrowDownLeft, ArrowUpRight, Receipt } from 'lucide-react';
```

Add a third card after the "Enviar via PIX" link (after the closing `</Link>` of that block, before the closing `</main>`):

```tsx
      <Link
        href="/app/extrato"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <Receipt className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Extrato</p>
          <p className="text-sm text-muted-foreground">Histórico de transações</p>
        </div>
      </Link>
```

- [ ] **Step 2: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat(ui): dashboard link to /app/extrato"
```

---

## Task 7: Verificação final

**Files:** none (verification only)

- [ ] **Step 1: Run full test suite**

Run: `corepack pnpm test`
Expected: all tests pass (previous total 119 + new tests from Tasks 1-3, ~17 new tests → ~136)

- [ ] **Step 2: Run coverage**

Run: `corepack pnpm test:cov`
Expected: coverage stays at or above the Plano 4 baseline (89.06% statements / 79.8% branches / 85.71% functions / 94% lines); new uncovered lines, if any, should be defensive/unreachable branches consistent with existing patterns.

- [ ] **Step 3: Type check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors

- [ ] **Step 4: Dispatch final whole-implementation code reviewer**

Review the diff for Tasks 1-6 as a whole (not just per-task): check for consistency between `src/services/extrato.ts`, the two route handlers, and the two UI pages (e.g., filter param names match between UI and API, `Estado`/`Direcao` label maps stay in sync if duplicated across the two UI files, error-code handling is consistent with `/app/enviar`'s established pattern). Fix any issues found directly or via fix-subagent.

- [ ] **Step 5: Final commit (if fixes were made)**

```bash
git add -A
git commit -m "fix(extrato): ajustes da revisão final"
```
