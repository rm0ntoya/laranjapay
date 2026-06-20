# Metas & Conquistas (Gamificação) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Barra de meta de volume no header (+ ícone de perfil) e aba "Conquistas" estilo Duolingo, com marcos de volume e conquistas de ação — tudo derivado das transações existentes.

**Architecture:** Lógica pura (marcos + registry) testável; serviço agrega stats do DB; uma server fn entrega tudo; UI consome via react-query. Sem migration.

**Tech Stack:** TanStack Start, Drizzle/Postgres, framer-motion, lucide-react, Vitest.

**Spec:** `docs/superpowers/specs/2026-06-20-metas-conquistas-design.md`

**Convenções:**
- Testes DB: `node_modules/.bin/vitest run <file>` (NÃO pnpm). Postgres docker `ultrapay-pg` :5432 (`docker start ultrapay-pg` se parado).
- `@/` = `src/`. Server fns: `createServerFn` + `requireUserId` (`@/lib/session`) + `getDb()` (`@/lib/server/db.server`), imports dinâmicos.
- Transações concluídas de entrada: `direcao='cash_in'` e `estado IN ('completed','confirmed')`.
- UI: tokens `bg-card`, `bg-gradient-brand`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-background`. framer-motion já usado.
- Após criar rota: `node_modules/.bin/vite build` regenera `routeTree.gen.ts`.

---

## File Structure

**Criar:**
- `src/lib/achievements/tiers.ts` — marcos + helpers (puro).
- `src/lib/achievements/tiers.test.ts`
- `src/lib/achievements/registry.ts` — registry + `evaluate` (puro).
- `src/lib/achievements/registry.test.ts`
- `src/services/achievements.ts` — `buildStats(db, userId)`.
- `src/services/achievements.test.ts`
- `src/lib/api/achievements.functions.ts` — `getAchievementsFn`.
- `src/components/app/MetaWidget.tsx` — pílula/anel no header.
- `src/components/app/ProfileMenu.tsx` — avatar + dropdown.
- `src/components/app/AchievementCard.tsx` — placa/badge.
- `src/routes/app.conquistas.tsx` — página.

**Modificar:**
- `src/components/app/AppShell.tsx` — MetaWidget + ProfileMenu no header; item de nav "Conquistas".

---

## Phase 1 — Lógica pura

### Task 1: Marcos de volume (tiers)

**Files:** Create `src/lib/achievements/tiers.ts`, `src/lib/achievements/tiers.test.ts`

- [ ] **Step 1: Teste falhando**

```ts
// src/lib/achievements/tiers.test.ts
import { describe, it, expect } from 'vitest';
import { TIERS_CENTS, tierAtual, proximoTier, progressoPct } from '@/lib/achievements/tiers';

describe('tiers', () => {
  it('marcos esperados em centavos', () => {
    expect(TIERS_CENTS).toEqual([0, 1_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000]);
  });
  it('tierAtual = maior marco cruzado', () => {
    expect(tierAtual(0)).toBe(0);
    expect(tierAtual(999_999)).toBe(0);
    expect(tierAtual(1_000_000)).toBe(1_000_000);
    expect(tierAtual(4_200_000)).toBe(1_000_000);
    expect(tierAtual(2_000_000_000)).toBe(1_000_000_000);
  });
  it('proximoTier = próximo marco ou null no topo', () => {
    expect(proximoTier(0)).toBe(1_000_000);
    expect(proximoTier(1_000_000)).toBe(10_000_000);
    expect(proximoTier(1_000_000_000)).toBeNull();
    expect(proximoTier(2_000_000_000)).toBeNull();
  });
  it('progressoPct dentro da faixa atual (0-100)', () => {
    expect(progressoPct(0)).toBe(0);
    expect(progressoPct(500_000)).toBe(50);     // metade de 0->10k
    expect(progressoPct(1_000_000)).toBe(0);     // recém atingiu 10k, 0% rumo a 100k
    expect(progressoPct(1_000_000_000)).toBe(100); // topo
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/lib/achievements/tiers.test.ts`
Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `src/lib/achievements/tiers.ts`**

```ts
// Marcos em centavos: 0, 10k, 100k, 500k, 1M, 5M, 10M (R$).
export const TIERS_CENTS = [0, 1_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000] as const;

export function tierAtual(totalCents: number): number {
  let cur = TIERS_CENTS[0];
  for (const t of TIERS_CENTS) if (totalCents >= t) cur = t;
  return cur;
}

export function proximoTier(totalCents: number): number | null {
  for (const t of TIERS_CENTS) if (totalCents < t) return t;
  return null;
}

/** Progresso (0-100) dentro da faixa [tierAtual, proximoTier]. 100 no topo. */
export function progressoPct(totalCents: number): number {
  const base = tierAtual(totalCents);
  const next = proximoTier(totalCents);
  if (next === null) return 100;
  const span = next - base;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((totalCents - base) / span) * 100)));
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/lib/achievements/tiers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/achievements/tiers.ts src/lib/achievements/tiers.test.ts
git commit -m "feat(conquistas): marcos de volume + helpers de progresso"
```

---

### Task 2: Registry de conquistas

**Files:** Create `src/lib/achievements/registry.ts`, `src/lib/achievements/registry.test.ts`

- [ ] **Step 1: Teste falhando**

```ts
// src/lib/achievements/registry.test.ts
import { describe, it, expect } from 'vitest';
import { evaluateAchievements, type AchievementStats } from '@/lib/achievements/registry';

const baseStats: AchievementStats = {
  totalRecebidoCents: 0, numRecebimentos: 0,
  temPrimeiraCobranca: false, temVendaLink: false, temPrimeiroSaque: false, contaVerificada: false,
};

describe('evaluateAchievements', () => {
  it('tudo bloqueado no estado zero', () => {
    const out = evaluateAchievements(baseStats);
    expect(out.every((a) => !a.desbloqueada)).toBe(true);
    expect(out.length).toBeGreaterThanOrEqual(13);
  });
  it('placa de volume 10k desbloqueia em 1M centavos', () => {
    const out = evaluateAchievements({ ...baseStats, totalRecebidoCents: 1_000_000 });
    const placa = out.find((a) => a.id === 'volume_10k')!;
    expect(placa.desbloqueada).toBe(true);
  });
  it('conta verificada desbloqueia', () => {
    const out = evaluateAchievements({ ...baseStats, contaVerificada: true });
    expect(out.find((a) => a.id === 'conta_verificada')!.desbloqueada).toBe(true);
  });
  it('progresso de 100 transações', () => {
    const out = evaluateAchievements({ ...baseStats, numRecebimentos: 47 });
    const c = out.find((a) => a.id === 'recebimentos_100')!;
    expect(c.desbloqueada).toBe(false);
    expect(c.progressoPct).toBe(47);
    expect(c.progressoLabel).toBe('47/100');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/lib/achievements/registry.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar `src/lib/achievements/registry.ts`**

```ts
import { TIERS_CENTS, progressoPct } from './tiers';

export interface AchievementStats {
  totalRecebidoCents: number;
  numRecebimentos: number;
  temPrimeiraCobranca: boolean;
  temVendaLink: boolean;
  temPrimeiroSaque: boolean;
  contaVerificada: boolean;
}

export interface AchievementResult {
  id: string;
  titulo: string;
  descricao: string;
  icone: string;        // nome do ícone lucide (ex: 'Trophy')
  tipo: 'volume' | 'acao';
  desbloqueada: boolean;
  progressoPct?: number;     // 0-100 (para os com progresso)
  progressoLabel?: string;   // ex: '47/100'
}

const VOLUME_LABELS: Record<number, string> = {
  1_000_000: '10k', 10_000_000: '100k', 50_000_000: '500k',
  100_000_000: '1M', 500_000_000: '5M', 1_000_000_000: '10M',
};

function volumeAchievements(s: AchievementStats): AchievementResult[] {
  return TIERS_CENTS.filter((t) => t > 0).map((marco) => ({
    id: `volume_${VOLUME_LABELS[marco]}`,
    titulo: `R$ ${VOLUME_LABELS[marco]} recebidos`,
    descricao: `Receba R$ ${VOLUME_LABELS[marco]} no total.`,
    icone: 'Trophy',
    tipo: 'volume' as const,
    desbloqueada: s.totalRecebidoCents >= marco,
    progressoPct: s.totalRecebidoCents >= marco ? 100 : Math.min(99, Math.round((s.totalRecebidoCents / marco) * 100)),
  }));
}

interface ActionDef {
  id: string; titulo: string; descricao: string; icone: string;
  done: (s: AchievementStats) => boolean;
  progress?: (s: AchievementStats) => { pct: number; label: string };
}

const ACTIONS: ActionDef[] = [
  { id: 'conta_verificada', titulo: 'Conta verificada', descricao: 'Verifique email e documentos.', icone: 'ShieldCheck', done: (s) => s.contaVerificada },
  { id: 'primeira_cobranca', titulo: 'Primeira cobrança paga', descricao: 'Receba seu primeiro pagamento.', icone: 'Receipt', done: (s) => s.numRecebimentos >= 1 },
  { id: 'venda_link', titulo: 'Primeira venda por link', descricao: 'Venda usando um link de pagamento.', icone: 'Link2', done: (s) => s.temVendaLink },
  { id: 'primeiro_saque', titulo: 'Primeiro saque', descricao: 'Saque dinheiro da conta.', icone: 'ArrowUpRight', done: (s) => s.temPrimeiroSaque },
  { id: 'recebimentos_10', titulo: '10 recebimentos', descricao: 'Receba 10 pagamentos.', icone: 'Star', done: (s) => s.numRecebimentos >= 10, progress: (s) => ({ pct: Math.min(100, Math.round((s.numRecebimentos / 10) * 100)), label: `${Math.min(s.numRecebimentos, 10)}/10` }) },
  { id: 'recebimentos_100', titulo: '100 recebimentos', descricao: 'Receba 100 pagamentos.', icone: 'Star', done: (s) => s.numRecebimentos >= 100, progress: (s) => ({ pct: Math.min(100, Math.round((s.numRecebimentos / 100) * 100)), label: `${Math.min(s.numRecebimentos, 100)}/100` }) },
  { id: 'recebimentos_1000', titulo: '1000 recebimentos', descricao: 'Receba 1000 pagamentos.', icone: 'Crown', done: (s) => s.numRecebimentos >= 1000, progress: (s) => ({ pct: Math.min(100, Math.round((s.numRecebimentos / 1000) * 100)), label: `${Math.min(s.numRecebimentos, 1000)}/1000` }) },
];

function actionAchievements(s: AchievementStats): AchievementResult[] {
  return ACTIONS.map((a) => {
    const desbloqueada = a.done(s);
    const p = a.progress?.(s);
    return {
      id: a.id, titulo: a.titulo, descricao: a.descricao, icone: a.icone, tipo: 'acao' as const,
      desbloqueada,
      ...(p ? { progressoPct: desbloqueada ? 100 : p.pct, progressoLabel: p.label } : {}),
    };
  });
}

export function evaluateAchievements(s: AchievementStats): AchievementResult[] {
  return [...volumeAchievements(s), ...actionAchievements(s)];
}

// reexport para conveniência
export { progressoPct };
```

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/lib/achievements/registry.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/achievements/registry.ts src/lib/achievements/registry.test.ts
git commit -m "feat(conquistas): registry de conquistas (volume + ação)"
```

---

## Phase 2 — Serviço + server fn

### Task 3: buildStats (agregação do DB)

**Files:** Create `src/services/achievements.ts`, `src/services/achievements.test.ts`

- [ ] **Step 1: Teste falhando**

```ts
// src/services/achievements.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { buildStats } from '@/services/achievements';
import { transacoes } from '@/db/schema';

async function addRecebimento(userId: string, valorCents: number, estado: 'completed' | 'pending_payment' = 'completed') {
  await testDb.insert(transacoes).values({
    userId, direcao: 'cash_in', estado,
    valorBaseCents: valorCents, taxaCents: 0, custoBspayCents: 0, liquidoCents: valorCents,
    idempotencyKey: `k-${userId}-${Math.random()}`,
  });
}

describe('buildStats', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('soma só recebimentos concluídos', async () => {
    const { user } = await createUser();
    await addRecebimento(user.id, 30000);
    await addRecebimento(user.id, 20000);
    await addRecebimento(user.id, 99999, 'pending_payment'); // ignorado
    const s = await buildStats(testDb, user.id);
    expect(s.totalRecebidoCents).toBe(50000);
    expect(s.numRecebimentos).toBe(2);
    expect(s.temPrimeiraCobranca).toBe(true);
  });

  it('zero quando sem transações', async () => {
    const { user } = await createUser();
    const s = await buildStats(testDb, user.id);
    expect(s.totalRecebidoCents).toBe(0);
    expect(s.numRecebimentos).toBe(0);
    expect(s.temPrimeiraCobranca).toBe(false);
    expect(s.temPrimeiroSaque).toBe(false);
  });

  it('contaVerificada reflete email+kyc', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    const s = await buildStats(testDb, user.id);
    // createUser não marca emailVerified → false mesmo com kyc approved
    expect(s.contaVerificada).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/services/achievements.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar `src/services/achievements.ts`**

```ts
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, users, paymentLinks, linkPayments } from '@/db/schema';
import type { AchievementStats } from '@/lib/achievements/registry';

export async function buildStats(db: DB, userId: string): Promise<AchievementStats> {
  // recebimentos (cash_in concluído)
  const [recv] = await db
    .select({
      total: sql<string>`COALESCE(SUM(${transacoes.valorBaseCents}), 0)`,
      n: sql<string>`COUNT(*)`,
    })
    .from(transacoes)
    .where(and(eq(transacoes.userId, userId), eq(transacoes.direcao, 'cash_in'), inArray(transacoes.estado, ['completed', 'confirmed'])));

  const totalRecebidoCents = Number(recv?.total ?? 0);
  const numRecebimentos = Number(recv?.n ?? 0);

  // saque concluído
  const [saq] = await db
    .select({ n: sql<string>`COUNT(*)` })
    .from(transacoes)
    .where(and(eq(transacoes.userId, userId), eq(transacoes.direcao, 'cash_out'), inArray(transacoes.estado, ['completed', 'confirmed'])));
  const temPrimeiroSaque = Number(saq?.n ?? 0) > 0;

  // venda por link (link_payments paid de um link do usuário)
  const [vl] = await db
    .select({ n: sql<string>`COUNT(*)` })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .where(and(eq(paymentLinks.userId, userId), eq(linkPayments.status, 'paid')));
  const temVendaLink = Number(vl?.n ?? 0) > 0;

  // verificação
  const [u] = await db.select({ ev: users.emailVerified, kyc: users.kycStatus }).from(users).where(eq(users.id, userId));
  const contaVerificada = !!u?.ev && u?.kyc === 'approved';

  return {
    totalRecebidoCents,
    numRecebimentos,
    temPrimeiraCobranca: numRecebimentos >= 1,
    temVendaLink,
    temPrimeiroSaque,
    contaVerificada,
  };
}
```

> Confirme os nomes exportados em `@/db/schema` para `paymentLinks` e `linkPayments` (estão em `payment-links.ts`: `paymentLinks`, `linkPayments`). Confirme a coluna `linkPayments.paymentLinkId` e `linkPayments.status`.

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/services/achievements.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/achievements.ts src/services/achievements.test.ts
git commit -m "feat(conquistas): buildStats agrega recebimentos/saque/link/verificação"
```

---

### Task 4: Server fn getAchievementsFn

**Files:** Create `src/lib/api/achievements.functions.ts`

- [ ] **Step 1: Implementar**

```ts
import { createServerFn } from '@tanstack/react-start';

export const getAchievementsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getUserId } = await import('@/lib/session');
  const userId = await getUserId();
  if (!userId) {
    return { loggedIn: false as const };
  }
  const { getDb } = await import('@/lib/server/db.server');
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const { buildStats } = await import('@/services/achievements');
  const { evaluateAchievements } = await import('@/lib/achievements/registry');
  const { tierAtual, proximoTier, progressoPct } = await import('@/lib/achievements/tiers');

  const db = getDb();
  const stats = await buildStats(db, userId);
  const conquistas = evaluateAchievements(stats);
  const [u] = await db.select({ nome: users.fullName, username: users.username, email: users.email }).from(users).where(eq(users.id, userId));

  return {
    loggedIn: true as const,
    userNome: u?.nome ?? u?.username ?? 'Você',
    userEmail: u?.email ?? '',
    totalRecebidoCents: stats.totalRecebidoCents,
    tierAtualCents: tierAtual(stats.totalRecebidoCents),
    proximoTierCents: proximoTier(stats.totalRecebidoCents),
    progressoPct: progressoPct(stats.totalRecebidoCents),
    conquistas,
    totalDesbloqueadas: conquistas.filter((c) => c.desbloqueada).length,
    totalConquistas: conquistas.length,
  };
});
```

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/achievements.functions.ts
git commit -m "feat(conquistas): server fn getAchievementsFn"
```

---

## Phase 3 — UI

### Task 5: MetaWidget + ProfileMenu

**Files:** Create `src/components/app/MetaWidget.tsx`, `src/components/app/ProfileMenu.tsx`

- [ ] **Step 1: Criar `MetaWidget.tsx`**

```tsx
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { formatBRL } from '@/lib/mock-data';

function tierLabel(cents: number | null): string {
  if (cents === null) return '10M+';
  const map: Record<number, string> = { 0: 'Início', 1_000_000: '10k', 10_000_000: '100k', 50_000_000: '500k', 100_000_000: '1M', 500_000_000: '5M', 1_000_000_000: '10M' };
  return map[cents] ?? '';
}

export function MetaWidget() {
  const { data } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  if (!data || !data.loggedIn) return null;
  const pct = data.progressoPct;
  const proximo = data.proximoTierCents;

  return (
    <Link
      to="/app/conquistas"
      className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 transition-colors hover:border-lp-orange-light/60 sm:flex"
      title="Suas conquistas"
    >
      <Trophy className="h-4 w-4 text-lp-orange" />
      <span className="text-xs font-semibold tabular-nums text-foreground">{formatBRL(data.totalRecebidoCents / 100)}</span>
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-muted">
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-brand"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </span>
      <span className="text-[11px] text-muted-foreground">{proximo === null ? 'máx' : tierLabel(proximo)}</span>
    </Link>
  );
}
```

- [ ] **Step 2: Criar `ProfileMenu.tsx`**

```tsx
import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Trophy, ShieldCheck, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { logoutFn } from '@/lib/api/auth.functions';
import { clearRememberMe } from '@/hooks/useIdleTimeout';

function initials(nome: string): string {
  const parts = nome.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U';
}

export function ProfileMenu() {
  const { data } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  if (!data || !data.loggedIn) return null;

  const logout = async () => { clearRememberMe(); await logoutFn(); navigate({ to: '/' }); };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Perfil"
        className="grid h-9 w-9 place-items-center rounded-full bg-gradient-brand text-sm font-bold text-primary-foreground"
      >
        {initials(data.userNome)}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
          <div className="border-b border-border px-4 py-3">
            <p className="truncate text-sm font-semibold text-foreground">{data.userNome}</p>
            <p className="truncate text-xs text-muted-foreground">{data.userEmail}</p>
          </div>
          <Link to="/app/conquistas" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-muted">
            <Trophy className="h-4 w-4 text-lp-orange" /> Conquistas
          </Link>
          <Link to="/app/config/seguranca" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-muted">
            <ShieldCheck className="h-4 w-4 text-muted-foreground" /> Segurança
          </Link>
          <button onClick={logout} className={cn('flex w-full items-center gap-2.5 border-t border-border px-4 py-2.5 text-sm text-destructive hover:bg-muted')}>
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "MetaWidget|ProfileMenu"` → vazio.

- [ ] **Step 4: Commit**

```bash
git add src/components/app/MetaWidget.tsx src/components/app/ProfileMenu.tsx
git commit -m "feat(conquistas): MetaWidget + ProfileMenu do header"
```

---

### Task 6: Montar no header do AppShell

**Files:** Modify `src/components/app/AppShell.tsx`

- [ ] **Step 1: Importar** (junto aos imports de componentes do app):

```tsx
import { MetaWidget } from "@/components/app/MetaWidget";
import { ProfileMenu } from "@/components/app/ProfileMenu";
```

- [ ] **Step 2: Inserir no cluster direito do header.** Localizar o bloco (em `Shell`):

```tsx
        <div className="flex items-center gap-1">
          <button
            onClick={toggle}
            aria-label="Alternar tema"
            className="grid h-11 w-11 place-items-center rounded-xl text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
          >
            {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <NotificationBell />
        </div>
```

e substituir por (MetaWidget antes do toggle, ProfileMenu após o sino):

```tsx
        <div className="flex items-center gap-2">
          <MetaWidget />
          <button
            onClick={toggle}
            aria-label="Alternar tema"
            className="grid h-11 w-11 place-items-center rounded-xl text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
          >
            {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <NotificationBell />
          <ProfileMenu />
        </div>
```

- [ ] **Step 3: Adicionar item de nav "Conquistas".** No array `NAV`, após a entrada "Cripto" (ou onde fizer sentido), adicionar `{ to: "/app/conquistas", label: "Conquistas", icon: Trophy }`, e em `PAGE_TITLES` adicionar `"/app/conquistas": "Conquistas",`. Importar `Trophy` no import de `lucide-react`.

- [ ] **Step 4: Build**

Run: `node_modules/.bin/vite build 2>&1 | tail -3`
Expected: `✓ built` (a rota `/app/conquistas` será criada no T8; se o build reclamar do `to="/app/conquistas"` antes do T8, faça o T8 primeiro e volte ao build aqui).

- [ ] **Step 5: Commit**

```bash
git add src/components/app/AppShell.tsx
git commit -m "feat(conquistas): header com MetaWidget + ProfileMenu + nav Conquistas"
```

---

### Task 7: AchievementCard (placa/badge)

**Files:** Create `src/components/app/AchievementCard.tsx`

- [ ] **Step 1: Implementar**

```tsx
import { motion } from 'framer-motion';
import { Lock, Trophy, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = { Trophy, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown };

export interface AchievementCardData {
  id: string; titulo: string; descricao: string; icone: string;
  tipo: 'volume' | 'acao'; desbloqueada: boolean; progressoPct?: number; progressoLabel?: string;
}

export function AchievementCard({ a, index }: { a: AchievementCardData; index: number }) {
  const Icon = ICONS[a.icone] ?? Trophy;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.3) }}
      className={cn(
        'relative flex flex-col items-center rounded-2xl border p-4 text-center',
        a.desbloqueada ? 'border-lp-orange/40 bg-gradient-to-b from-lp-orange/10 to-card shadow-soft' : 'border-border bg-muted/30',
      )}
    >
      <span className={cn(
        'mb-2 grid h-14 w-14 place-items-center rounded-2xl',
        a.desbloqueada ? 'bg-gradient-brand text-primary-foreground shadow-glow-mint' : 'bg-muted text-muted-foreground',
      )}>
        {a.desbloqueada ? <Icon className="h-7 w-7" /> : <Lock className="h-6 w-6" />}
      </span>
      <p className={cn('text-sm font-semibold', a.desbloqueada ? 'text-foreground' : 'text-muted-foreground')}>{a.titulo}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{a.descricao}</p>
      {!a.desbloqueada && a.progressoPct !== undefined && (
        <div className="mt-2 w-full">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-lp-orange" style={{ width: `${a.progressoPct}%` }} />
          </div>
          {a.progressoLabel && <p className="mt-1 text-[11px] text-muted-foreground">{a.progressoLabel}</p>}
        </div>
      )}
      {a.desbloqueada && (
        <span className="mt-2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">Desbloqueada</span>
      )}
    </motion.div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep "AchievementCard"` → vazio.

- [ ] **Step 3: Commit**

```bash
git add src/components/app/AchievementCard.tsx
git commit -m "feat(conquistas): AchievementCard (placa/badge)"
```

---

### Task 8: Página /app/conquistas

**Files:** Create `src/routes/app.conquistas.tsx`

- [ ] **Step 1: Implementar**

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { BrandLoader } from '@/components/ui/brand-loader';
import { AchievementCard } from '@/components/app/AchievementCard';
import { formatBRL } from '@/lib/mock-data';

export const Route = createFileRoute('/app/conquistas')({
  head: () => ({ meta: [{ title: 'Conquistas — LaranjaPay' }] }),
  component: Conquistas,
});

function tierLabel(cents: number | null): string {
  if (cents === null) return '10M+';
  const map: Record<number, string> = { 1_000_000: 'R$ 10k', 10_000_000: 'R$ 100k', 50_000_000: 'R$ 500k', 100_000_000: 'R$ 1M', 500_000_000: 'R$ 5M', 1_000_000_000: 'R$ 10M' };
  return map[cents] ?? '';
}

function Conquistas() {
  const { data, isLoading } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;
  if (!data || !data.loggedIn) return null;

  const volume = data.conquistas.filter((c) => c.tipo === 'volume');
  const acoes = data.conquistas.filter((c) => c.tipo === 'acao');

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-[#0d0d0d] p-6 text-center text-white">
        <div className="pointer-events-none absolute left-1/2 top-0 h-48 w-72 -translate-x-1/2 rounded-full bg-lp-orange/20 blur-3xl" />
        <div className="relative">
          <Trophy className="mx-auto h-10 w-10 text-lp-orange" />
          <p className="mt-2 text-sm text-white/60">Total recebido</p>
          <p className="text-4xl font-extrabold tabular-nums">{formatBRL(data.totalRecebidoCents / 100)}</p>
          <div className="mx-auto mt-4 max-w-md">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-brand" style={{ width: `${data.progressoPct}%` }} />
            </div>
            <p className="mt-2 text-xs text-white/60">
              {data.proximoTierCents === null ? 'Nível máximo atingido! 🏆' : `${data.progressoPct}% rumo a ${tierLabel(data.proximoTierCents)}`}
            </p>
          </div>
          <p className="mt-4 text-sm font-medium text-white/80">{data.totalDesbloqueadas} de {data.totalConquistas} conquistas desbloqueadas</p>
        </div>
      </div>

      {/* Marcos de volume */}
      <section>
        <h2 className="mb-3 text-base font-bold text-foreground">Marcos de volume</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {volume.map((a, i) => <AchievementCard key={a.id} a={a} index={i} />)}
        </div>
      </section>

      {/* Conquistas de ação */}
      <section>
        <h2 className="mb-3 text-base font-bold text-foreground">Conquistas</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {acoes.map((a, i) => <AchievementCard key={a.id} a={a} index={i} />)}
        </div>
      </section>
    </div>
  );
}
```

- [ ] **Step 2: Build (regenera routeTree + valida)**

Run: `node_modules/.bin/vite build 2>&1 | tail -5`
Expected: `✓ built`; `routeTree.gen.ts` agora inclui `/app/conquistas`.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.conquistas.tsx src/routeTree.gen.ts
git commit -m "feat(conquistas): página /app/conquistas estilo Duolingo"
```

---

## Verificação final

- [ ] **Suíte da feature**

Run: `node_modules/.bin/vitest run src/lib/achievements src/services/achievements.test.ts`
Expected: tudo PASS.

- [ ] **Typecheck + build**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`; `node_modules/.bin/vite build` → `✓ built`.

- [ ] **Smoke (dev):** header mostra a pílula de meta (à esquerda do tema) + avatar de perfil (dropdown com Conquistas/Segurança/Sair). Clicar na meta ou no item de nav abre `/app/conquistas` com hero + placas de volume (bloqueadas/desbloqueadas) + badges de ação com progresso.

## Não-objetivos (YAGNI)

- Sem streak diário, sem nova tabela, sem notificação push de conquista.
- Marcos só de BRL recebido (não cripto).
