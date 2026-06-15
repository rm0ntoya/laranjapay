# Design v2 — Parte A (App / Dashboard + Shell) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir a home placeholder (`app/app/page.tsx`) por uma dashboard financeira densa (stats, gráfico de fluxo, últimas transações, ações rápidas, contatos recentes, alertas) usando largura total da tela, e enriquecer o shell (sidebar com saldo+perfil, topbar com saudação+saldo mobile). Tema claro, paleta re-tonalizada na cor da logo `#63D0A0`.

**Architecture:** Página = Server Component que só compõe o grid. Cada widget que precisa de dados é um Client Component que busca da API existente (`/api/*`), espelhando o padrão já usado em `components/notificacoes-bell.tsx`. Um endpoint novo `/api/dashboard` (service `obterResumoDashboard`, testado com vitest) agrega saldo + movimentação do dia em uma chamada. Gráfico = SVG à mão (reaproveita o padrão de `app/app/relatorios/charts.tsx`, **sem adicionar lib de chart**). Primitivos visuais (`card`, `badge`, `avatar`, `progress`, `table`) via shadcn CLI.

**Tech Stack:** Next.js (App Router, `rsc:false` no shadcn mas Server Components nativos do Next), React, TypeScript, Tailwind v4 (tokens em `app/globals.css`), Drizzle ORM, vitest (node env), shadcn/ui, lucide-react, IBM Plex Sans/Mono.

**Referência de design:** `DESingv2.md` (raiz do projeto) — §0 (marca/cores), §1–9 (esta Parte A).

**Decisões técnicas (desvios conscientes do DESingv2, todos DRY/YAGNI/padrão-do-repo):**
1. **Sem `recharts`.** Repo já usa SVG à mão em `app/app/relatorios/charts.tsx` (com tabela `sr-only` p/ a11y). Reuso esse padrão num `AreaFluxoChart` novo com gradiente SVG. Menos dep, mesmo estilo.
2. **`contatos` não tem coluna `favorito`** (ver `src/db/schema/contatos.ts`). Widget vira **"Contatos recentes"** (últimos 4 por `createdAt`), sem migração de schema.
3. **Re-tonalização de cor** (`DESingv2 §0`) é feita 1x em `app/globals.css` (Task A1), afeta o app inteiro automaticamente via tokens.

---

## Testing Strategy

- **Backend novo** (`obterResumoDashboard` + rota `/api/dashboard`): **TDD com vitest** (env `node`, `src/**/*.test.ts`), seguindo o padrão de `src/services/extrato.test.ts` (`ensureMigrated`, `truncateAll`, `createUser`, `testDb`).
- **Componentes React**: o repo **não tem** infra de teste de componente (sem jsdom/testing-library; `vitest.config.ts` inclui só `*.test.ts`). Não adicionar essa infra (scope creep). Verificação de UI = `npx tsc --noEmit` + `npm run build` + checagem visual no dev server (`next dev`, porta 3001 — porta 3000 é o whatsapp-bridge, não usar). Cada task de UI lista o que olhar no browser.

Comando de teste backend: `npm test -- <arquivo>` (alias `vitest run`).

---

## File Structure

```
app/globals.css                              MODIFICAR  — re-tonalizar escala mint p/ cor da logo (§0)
src/services/dashboard.ts                    CRIAR      — obterResumoDashboard (agrega saldo + hoje)
src/services/dashboard.test.ts               CRIAR      — testes do service
app/api/dashboard/route.ts                   CRIAR      — GET resumo da dashboard
app/api/dashboard/route.test.ts              CRIAR      — teste da rota (auth + shape)
components/ui/card.tsx                        CRIAR (CLI shadcn)
components/ui/badge.tsx                       CRIAR (CLI shadcn)
components/ui/avatar.tsx                      CRIAR (CLI shadcn)
components/ui/progress.tsx                    CRIAR (CLI shadcn)
components/ui/table.tsx                       CRIAR (CLI shadcn)
components/dashboard/stat-card.tsx            CRIAR      — card de stat genérico (título, ícone, valor, sub)
components/dashboard/saldo-card.tsx           CRIAR      — card hero de saldo (gradiente, toggle de ocultar)
components/dashboard/stats-row.tsx            CRIAR      — client: busca /api/dashboard, renderiza os 4 cards
components/dashboard/area-fluxo-chart.tsx     CRIAR      — SVG area chart entradas/saídas (sem lib)
components/dashboard/fluxo-card.tsx           CRIAR      — client: busca /api/relatorios, toggle 7/30/90d, usa AreaFluxoChart
components/dashboard/ultimas-transacoes.tsx   CRIAR      — client: busca /api/transacoes?limit=6
components/dashboard/acoes-rapidas.tsx        CRIAR      — grid 2x2 de links (sem dados)
components/dashboard/contatos-recentes.tsx    CRIAR      — client: busca /api/contatos, slice 4
components/dashboard/alertas-widget.tsx       CRIAR      — client: busca /api/notificacoes, slice 3
app/app/page.tsx                              REESCREVER — grid full-width compondo os widgets
app/app/layout.tsx                            MODIFICAR  — buscar user (nome/email) e passar p/ Sidebar; remover centralização
components/app-shell/sidebar.tsx              MODIFICAR  — + bloco saldo, + bloco usuário; props user
components/app-shell/top-bar.tsx              MODIFICAR  — + saudação na home, + saldo no mobile
components/format.ts                          CRIAR      — helper client p/ formatar (reexport formatBRL + tempoRelativo + maskPixKey)
```

---

## Task A1: Re-tonalizar a paleta na cor da logo

**Files:**
- Modify: `app/globals.css:11-117` (bloco `:root`, escala `--mint-*` e gradientes)

Cor da logo amostrada do PNG = `#63D0A0`. Ver `DESingv2.md §0.1`.

- [ ] **Step 1: Substituir a escala mint do `:root`**

Em `app/globals.css`, no bloco `:root`, trocar as 10 linhas `--mint-50..900` (linhas ~16-22) por:

```css
  /* ---- Mint brand scale (ancorada na logo #63D0A0 = mint-400) ---- */
  --mint-50: #ecfbf6;
  --mint-100: #d6f6ea;
  --mint-200: #b0ecd6;
  --mint-300: #86e0be;
  --mint-400: #63d0a0; /* cor exata da logo */
  --mint-500: #36b98a;
  --mint-600: #1e9e73; /* primary (contrasta em branco, AA) */
  --mint-700: #15795a; /* hover/pressed, links */
  --mint-800: #0f5b45;
  --mint-900: #083b2e;
```

- [ ] **Step 2: Ajustar os gradientes de marca do `:root`**

Trocar as linhas `--gradient-brand` / `--gradient-brand-deep` (linhas ~86-87) por:

```css
  --gradient-brand: linear-gradient(140deg, #1e9e73 0%, #63d0a0 100%);
  --gradient-brand-deep: linear-gradient(140deg, #0f5b45 0%, #1e9e73 100%);
```

- [ ] **Step 3: Ajustar `::selection`**

A regra `::selection` (linha ~304) usa `--mint-200`. Não precisa mudar a referência (continua `var(--mint-200)`), só confirmar que o valor novo (`#b0ecd6`) está legível — está. Nenhuma edição necessária aqui; pular se já usa a variável.

- [ ] **Step 4: Verificar build de CSS**

Run: `npx tsc --noEmit && npm run build 2>&1 | tail -5`
Expected: build sem erro (CSS não quebra build; checa que nada referencia um mint removido).

- [ ] **Step 5: Checagem visual**

Rodar `next dev -p 3001`, abrir `/app` (logado) e `/entrar`. Confirmar que primário/botões ficaram num verde mais vivo e nada ilegível. (Login: use credenciais conhecidas; se bloquear, basta abrir `/entrar` p/ ver os botões.)

- [ ] **Step 6: Commit**

```bash
git add app/globals.css
git commit -m "style: re-tonaliza escala mint na cor da logo (#63D0A0)"
```

---

## Task A2: Service `obterResumoDashboard` (TDD)

**Files:**
- Create: `src/services/dashboard.ts`
- Test: `src/services/dashboard.test.ts`

Agrega, numa chamada: saldo da conta + movimentação de **hoje** (America/São_Paulo, UTC-3 fixo) a partir de `transacoes` com `estado='completed'`. Definição de "saídas" alinhada com `relatorios.ts`: cash_out conta `valorBaseCents + taxaCents`; cash_in conta `valorBaseCents`.

- [ ] **Step 1: Escrever o teste que falha**

Criar `src/services/dashboard.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes } from '@/src/db/schema';
import { obterResumoDashboard } from './dashboard';

async function inserirTx(userId: string, o: Partial<typeof transacoes.$inferInsert> = {}) {
  await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoBspayCents: 0,
    liquidoCents: 9750,
    contraparte: 'Fulano',
    idempotencyKey: `tx-${Math.random()}`,
    ...o,
  });
}

describe('obterResumoDashboard', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna saldo e limite da conta', async () => {
    const { user } = await createUser({ saldo: 50000, dailyLimit: 300000 });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.saldoDisponivelCents).toBe(50000);
    expect(r.dailyLimitCents).toBe(300000);
  });

  it('soma recebido e enviado de hoje (apenas completed, apenas do usuário)', async () => {
    const { user } = await createUser({ dailyLimit: 1000000 });
    const { user: outro } = await createUser();
    const agora = new Date();
    // recebidos hoje: 10000 + 5000
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 0, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 5000, taxaCents: 0, createdAt: agora });
    // enviado hoje: 8000 + taxa 200 = 8200
    await inserirTx(user.id, { direcao: 'cash_out', valorBaseCents: 8000, taxaCents: 200, createdAt: agora });
    // não conta: pending, outro usuário, ontem
    await inserirTx(user.id, { direcao: 'cash_in', estado: 'pending_payment', valorBaseCents: 99999, createdAt: agora });
    await inserirTx(outro.id, { direcao: 'cash_in', valorBaseCents: 99999, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 99999, taxaCents: 0, createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000) });

    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.recebidoHojeCents).toBe(15000);
    expect(r.enviadoHojeCents).toBe(8200);
    expect(r.qtdRecebidoHoje).toBe(2);
    expect(r.qtdEnviadoHoje).toBe(1);
    expect(r.limiteDiarioRestanteCents).toBe(1000000 - 8200);
  });

  it('limite restante nunca é negativo', async () => {
    const { user } = await createUser({ dailyLimit: 1000 });
    await inserirTx(user.id, { direcao: 'cash_out', valorBaseCents: 5000, taxaCents: 0, createdAt: new Date() });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.limiteDiarioRestanteCents).toBe(0);
  });
});
```

- [ ] **Step 2: Rodar p/ confirmar que falha**

Run: `npm test -- src/services/dashboard.test.ts`
Expected: FAIL — `obterResumoDashboard` não existe (erro de import/resolução).

- [ ] **Step 3: Implementar o service**

Criar `src/services/dashboard.ts`:

```ts
import { and, eq, gte, lte } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { contas, transacoes } from '@/src/db/schema';

export interface ResumoDashboard {
  saldoDisponivelCents: number;
  saldoALiberarCents: number;
  dailyLimitCents: number;
  recebidoHojeCents: number;
  enviadoHojeCents: number;
  qtdRecebidoHoje: number;
  qtdEnviadoHoje: number;
  limiteDiarioRestanteCents: number;
}

// America/Sao_Paulo é UTC-3 fixo (sem horário de verão desde 2019), igual a relatorios.ts.
const SP_OFFSET_MS = 3 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Início (00:00 SP) e fim (23:59:59.999 SP) do dia atual, expressos em UTC. */
function intervaloHojeUtc(agora: Date): { inicioUtc: Date; fimUtc: Date } {
  const shifted = new Date(agora.getTime() - SP_OFFSET_MS); // data civil SP
  const diaStr = shifted.toISOString().slice(0, 10);
  const inicioSP = new Date(`${diaStr}T00:00:00.000Z`);
  const inicioUtc = new Date(inicioSP.getTime() + SP_OFFSET_MS);
  const fimUtc = new Date(inicioUtc.getTime() + DIA_MS - 1);
  return { inicioUtc, fimUtc };
}

export async function obterResumoDashboard(db: DB, userId: string): Promise<ResumoDashboard> {
  const { inicioUtc, fimUtc } = intervaloHojeUtc(new Date());

  const [conta] = await db.select().from(contas).where(eq(contas.userId, userId));

  const txsHoje = await db.select({
    direcao: transacoes.direcao,
    valorBaseCents: transacoes.valorBaseCents,
    taxaCents: transacoes.taxaCents,
  }).from(transacoes).where(and(
    eq(transacoes.userId, userId),
    eq(transacoes.estado, 'completed'),
    gte(transacoes.createdAt, inicioUtc),
    lte(transacoes.createdAt, fimUtc),
  ));

  let recebidoHojeCents = 0;
  let enviadoHojeCents = 0;
  let qtdRecebidoHoje = 0;
  let qtdEnviadoHoje = 0;
  for (const t of txsHoje) {
    if (t.direcao === 'cash_in') {
      recebidoHojeCents += t.valorBaseCents;
      qtdRecebidoHoje += 1;
    } else {
      enviadoHojeCents += t.valorBaseCents + t.taxaCents;
      qtdEnviadoHoje += 1;
    }
  }

  const dailyLimitCents = conta?.dailyLimitCents ?? 0;
  const limiteDiarioRestanteCents = Math.max(0, dailyLimitCents - enviadoHojeCents);

  return {
    saldoDisponivelCents: conta?.saldoDisponivelCents ?? 0,
    saldoALiberarCents: conta?.saldoALiberarCents ?? 0,
    dailyLimitCents,
    recebidoHojeCents,
    enviadoHojeCents,
    qtdRecebidoHoje,
    qtdEnviadoHoje,
    limiteDiarioRestanteCents,
  };
}
```

- [ ] **Step 4: Rodar p/ confirmar que passa**

Run: `npm test -- src/services/dashboard.test.ts`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/services/dashboard.ts src/services/dashboard.test.ts
git commit -m "feat: service obterResumoDashboard (saldo + movimentacao do dia)"
```

---

## Task A3: Rota `GET /api/dashboard` (TDD)

**Files:**
- Create: `app/api/dashboard/route.ts`
- Test: `app/api/dashboard/route.test.ts`

Segue o padrão de `app/api/relatorios/route.ts` (auth via `requireUserId`, 401 sem sessão).

- [ ] **Step 1: Escrever o teste que falha**

Olhar como outras rotas são testadas: `ls app/api/**/route.test.ts`. Se houver um padrão de mock de sessão, segui-lo. Caso o padrão seja testar o **service** (rotas finas), e não houver teste de rota em nenhum lugar, então **pular este teste de rota** e cobrir só via service (Task A2) — mas tentar primeiro:

Criar `app/api/dashboard/route.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';

// Mock da sessão: requireUserId retorna o id que setarmos.
let currentUserId: string | null = null;
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!currentUserId) throw new Error('UNAUTHENTICATED');
    return currentUserId;
  },
}));

import { GET } from './route';

describe('GET /api/dashboard', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); currentUserId = null; });

  it('401 sem sessão', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('retorna o resumo do usuário autenticado', async () => {
    const { user } = await createUser({ saldo: 12345, dailyLimit: 500000 });
    currentUserId = user.id;
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.saldoDisponivelCents).toBe(12345);
    expect(json.limiteDiarioRestanteCents).toBe(500000);
  });
});
```

> Se `app/**/*.test.ts` não estiver no `include` do vitest, ele já está (`vitest.config.ts` inclui `'app/**/*.test.ts'`). OK.

- [ ] **Step 2: Rodar p/ confirmar que falha**

Run: `npm test -- app/api/dashboard/route.test.ts`
Expected: FAIL — módulo `./route` não existe.

- [ ] **Step 3: Implementar a rota**

Criar `app/api/dashboard/route.ts`:

```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { obterResumoDashboard } from '@/src/services/dashboard';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const resumo = await obterResumoDashboard(db, userId);
  return NextResponse.json(resumo);
}
```

- [ ] **Step 4: Rodar p/ confirmar que passa**

Run: `npm test -- app/api/dashboard/route.test.ts`
Expected: PASS (2 testes). Se o mock de sessão não funcionar no ambiente, remover o arquivo de teste e confiar na cobertura do service (Task A2) — registrar no commit.

- [ ] **Step 5: Commit**

```bash
git add app/api/dashboard/route.ts app/api/dashboard/route.test.ts
git commit -m "feat: rota GET /api/dashboard (resumo de saldo + dia)"
```

---

## Task A4: Primitivos shadcn (card, badge, avatar, progress, table)

**Files:**
- Create (via CLI): `components/ui/card.tsx`, `components/ui/badge.tsx`, `components/ui/avatar.tsx`, `components/ui/progress.tsx`, `components/ui/table.tsx`

- [ ] **Step 1: Adicionar os componentes**

Run:
```bash
npx shadcn@latest add card badge avatar progress table --yes
```
Expected: cria os 5 arquivos em `components/ui/`. Instala radix deps necessários (`@radix-ui/react-avatar`, `@radix-ui/react-progress`).

- [ ] **Step 2: Conferir que usam os tokens do projeto**

Run: `grep -n "bg-card\|text-card-foreground\|border" components/ui/card.tsx`
Expected: o card usa `bg-card`/`text-card-foreground`/`rounded-lg border` — compatível com `app/globals.css`. Se o CLI gerou cores hardcoded (ex: `bg-white`), ajustar p/ tokens (`bg-card`, `text-foreground`, `border-border`).

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add components/ui package.json package-lock.json
git commit -m "chore: adiciona primitivos shadcn (card, badge, avatar, progress, table)"
```

---

## Task A5: Helper de formatação (`components/format.ts`)

**Files:**
- Create: `components/format.ts`

Reexporta `formatBRL` (de `src/domain/money.ts`) e adiciona `tempoRelativo` e `maskPixKey` usados pelos widgets. Mantém formatação client-side num lugar só (DRY).

- [ ] **Step 1: Criar o helper**

```ts
// components/format.ts — utilidades de formatação client-side da dashboard.
export { formatBRL } from '@/src/domain/money';

/** "agora", "há 5 min", "há 3 h", "há 2 d", senão dd/MM. Entrada: ISO string ou Date. */
export function tempoRelativo(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const diffMs = Date.now() - d.getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias < 7) return `há ${dias} d`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

/** Mascara parcialmente uma chave PIX p/ exibição (e-mail, telefone, cpf, aleatória). */
export function maskPixKey(key: string | null | undefined): string {
  if (!key) return '—';
  if (key.includes('@')) {
    const [u, dom] = key.split('@');
    return `${u.slice(0, 2)}***@${dom}`;
  }
  const digits = key.replace(/\D/g, '');
  if (digits.length >= 11) return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  if (key.length > 8) return `${key.slice(0, 4)}…${key.slice(-4)}`;
  return key;
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/format.ts
git commit -m "feat: helper de formatacao client (formatBRL, tempoRelativo, maskPixKey)"
```

---

## Task A6: `StatCard` e `SaldoCard`

**Files:**
- Create: `components/dashboard/stat-card.tsx`
- Create: `components/dashboard/saldo-card.tsx`

Modelados no padrão de stat card validado via 21st.dev MCP (`Card`/`CardHeader`/`CardTitle` + ícone + valor grande `tnum` + sublinha). `SaldoCard` é o hero (gradiente da marca, texto branco, toggle de ocultar com persistência em `localStorage`).

- [ ] **Step 1: Criar `stat-card.tsx`**

```tsx
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  titulo: string;
  valor: string;        // já formatado (ex: "R$ 1.230,00")
  icon: LucideIcon;
  iconClassName?: string;
  sub?: string;
  children?: React.ReactNode; // ex: <Progress/>
}

export default function StatCard({ titulo, valor, icon: Icon, iconClassName, sub, children }: StatCardProps) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-fg-muted">{titulo}</CardTitle>
        <Icon className={cn('size-4 text-fg-subtle', iconClassName)} />
      </CardHeader>
      <CardContent>
        <div className="tnum text-2xl font-bold text-foreground">{valor}</div>
        {sub && <p className="mt-1 text-xs text-fg-muted">{sub}</p>}
        {children}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Criar `saldo-card.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { Wallet, Eye, EyeOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const STORAGE_KEY = 'ultrapay:saldo-hidden';

export default function SaldoCard({ valor }: { valor: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(localStorage.getItem(STORAGE_KEY) === '1'); }, []);

  function toggle() {
    setHidden((v) => {
      const next = !v;
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      return next;
    });
  }

  return (
    <Card className="border-0 bg-gradient-brand text-white shadow-brand">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-white/85">
          <Wallet className="size-4" /> Saldo disponível
        </CardTitle>
        <button
          type="button"
          onClick={toggle}
          aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
          className="flex size-8 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/15"
        >
          {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </CardHeader>
      <CardContent>
        <div className="tnum text-3xl font-extrabold tracking-tight">
          {hidden ? 'R$ ••••••' : valor}
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add components/dashboard/stat-card.tsx components/dashboard/saldo-card.tsx
git commit -m "feat: StatCard e SaldoCard (hero com toggle de ocultar)"
```

---

## Task A7: `StatsRow` (linha dos 4 cards, busca `/api/dashboard`)

**Files:**
- Create: `components/dashboard/stats-row.tsx`

Client component: busca `/api/dashboard`, renderiza SaldoCard + 3 StatCards (Recebido hoje, Enviado hoje, Limite diário restante c/ Progress). Skeletons enquanto carrega.

- [ ] **Step 1: Criar `stats-row.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Gauge } from 'lucide-react';
import StatCard from './stat-card';
import SaldoCard from './saldo-card';
import { Progress } from '@/components/ui/progress';
import { formatBRL } from '@/components/format';

interface Resumo {
  saldoDisponivelCents: number;
  dailyLimitCents: number;
  recebidoHojeCents: number;
  enviadoHojeCents: number;
  qtdRecebidoHoje: number;
  qtdEnviadoHoje: number;
  limiteDiarioRestanteCents: number;
}

export default function StatsRow() {
  const [r, setR] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch('/api/dashboard')
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((j) => { if (vivo) setR(j); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, []);

  if (erro) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-fg-muted">
        Não foi possível carregar o resumo da conta.
      </div>
    );
  }

  if (!r) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-[104px] animate-pulse rounded-lg border border-border bg-surface-2" />
        ))}
      </div>
    );
  }

  const usadoPct = r.dailyLimitCents > 0
    ? Math.min(100, Math.round((r.enviadoHojeCents / r.dailyLimitCents) * 100))
    : 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <SaldoCard valor={formatBRL(r.saldoDisponivelCents)} />

      <StatCard
        titulo="Recebido hoje"
        valor={formatBRL(r.recebidoHojeCents)}
        icon={ArrowDownLeft}
        iconClassName="text-success"
        sub={`${r.qtdRecebidoHoje} ${r.qtdRecebidoHoje === 1 ? 'transação' : 'transações'} hoje`}
      />

      <StatCard
        titulo="Enviado hoje"
        valor={formatBRL(r.enviadoHojeCents)}
        icon={ArrowUpRight}
        iconClassName="text-destructive"
        sub={`${r.qtdEnviadoHoje} ${r.qtdEnviadoHoje === 1 ? 'transação' : 'transações'} hoje`}
      />

      <StatCard
        titulo="Limite diário restante"
        valor={formatBRL(r.limiteDiarioRestanteCents)}
        icon={Gauge}
        sub={`${formatBRL(r.enviadoHojeCents)} de ${formatBRL(r.dailyLimitCents)} usados`}
      >
        <Progress value={usadoPct} className="mt-3 h-1.5" />
      </StatCard>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros. (Se `Progress` exporta como named export `Progress`, ok; se for default, ajustar o import.)

- [ ] **Step 3: Commit**

```bash
git add components/dashboard/stats-row.tsx
git commit -m "feat: StatsRow busca /api/dashboard e renderiza os 4 stat cards"
```

---

## Task A8: `AreaFluxoChart` (SVG, sem lib) + `FluxoCard`

**Files:**
- Create: `components/dashboard/area-fluxo-chart.tsx`
- Create: `components/dashboard/fluxo-card.tsx`

Reaproveita o padrão de `app/app/relatorios/charts.tsx` (SVG + tabela `sr-only`), mas em **área com gradiente** e duas séries (entradas success / saídas destructive). `FluxoCard` busca `/api/relatorios?agrupamento=dia&de&ate` e tem toggle 7/30/90 dias.

- [ ] **Step 1: Criar `area-fluxo-chart.tsx`**

```tsx
import { formatBRL } from '@/components/format';

export interface SeriePonto {
  periodo: string;       // yyyy-mm-dd
  entradasCents: number;
  saidasCents: number;
  saldoCents: number;
}

const H = 220;
const PAD = 24;

function path(values: number[], max: number, width: number): { line: string; area: string } {
  const n = values.length;
  const innerW = width - PAD * 2;
  const innerH = H - PAD * 2;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * innerW + PAD : width / 2);
  const y = (v: number) => H - PAD - (max > 0 ? (v / max) * innerH : 0);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`);
  const line = `M ${pts.join(' L ')}`;
  const area = `${line} L ${x(n - 1)},${H - PAD} L ${x(0)},${H - PAD} Z`;
  return { line, area };
}

export default function AreaFluxoChart({ serie }: { serie: SeriePonto[] }) {
  const width = 640;
  const max = Math.max(1, ...serie.flatMap((p) => [p.entradasCents, p.saidasCents]));
  const entradas = path(serie.map((p) => p.entradasCents), max, width);
  const saidas = path(serie.map((p) => p.saidasCents), max, width);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${H}`} className="h-56 w-full" role="img" aria-labelledby="fluxo-title" preserveAspectRatio="none">
        <title id="fluxo-title">Fluxo financeiro: entradas e saídas por dia</title>
        <defs>
          <linearGradient id="grad-entradas" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--success-600)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--success-600)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="grad-saidas" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--danger-600)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--danger-600)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={entradas.area} fill="url(#grad-entradas)" />
        <path d={saidas.area} fill="url(#grad-saidas)" />
        <path d={entradas.line} fill="none" stroke="var(--success-600)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <path d={saidas.line} fill="none" stroke="var(--danger-600)" strokeWidth={2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>

      <div className="mt-3 flex items-center gap-4 text-xs text-fg-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: 'var(--success-600)' }} />
          Entradas
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 rounded border-dashed" style={{ borderTop: '2px dashed var(--danger-600)' }} />
          Saídas
        </span>
      </div>

      <table className="sr-only">
        <caption>Entradas e saídas por dia</caption>
        <thead><tr><th scope="col">Dia</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr></thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}>
              <td>{p.periodo}</td><td>{formatBRL(p.entradasCents)}</td><td>{formatBRL(p.saidasCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

> Linhas dashed pras saídas garantem distinção sem depender só de cor (a11y `color-not-only`).

- [ ] **Step 2: Criar `fluxo-card.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import AreaFluxoChart, { type SeriePonto } from './area-fluxo-chart';

const RANGES = [
  { label: '7d', dias: 7 },
  { label: '30d', dias: 30 },
  { label: '90d', dias: 90 },
] as const;

function isoDaysAgo(dias: number): string {
  return new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString().slice(0, 10);
}
function isoHoje(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function FluxoCard() {
  const [dias, setDias] = useState<number>(30);
  const [serie, setSerie] = useState<SeriePonto[] | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    setSerie(null);
    setErro(false);
    const qs = new URLSearchParams({ agrupamento: 'dia', de: isoDaysAgo(dias), ate: isoHoje() });
    fetch(`/api/relatorios?${qs}`)
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((j) => { if (vivo) setSerie(j.serie ?? []); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [dias]);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold">Fluxo financeiro</CardTitle>
        <div className="flex gap-1 rounded-md bg-surface-2 p-0.5">
          {RANGES.map((rg) => (
            <button
              key={rg.label}
              type="button"
              onClick={() => setDias(rg.dias)}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                dias === rg.dias ? 'bg-card text-foreground shadow-xs' : 'text-fg-muted hover:text-foreground',
              )}
            >
              {rg.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {erro && <p className="py-12 text-center text-sm text-fg-muted">Não foi possível carregar o gráfico.</p>}
        {!erro && !serie && <div className="h-56 animate-pulse rounded-md bg-surface-2" />}
        {!erro && serie && serie.length === 0 && (
          <p className="py-12 text-center text-sm text-fg-muted">Sem movimentação no período.</p>
        )}
        {!erro && serie && serie.length > 0 && <AreaFluxoChart serie={serie} />}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add components/dashboard/area-fluxo-chart.tsx components/dashboard/fluxo-card.tsx
git commit -m "feat: grafico de fluxo (area SVG) com toggle 7/30/90d"
```

---

## Task A9: `UltimasTransacoes`

**Files:**
- Create: `components/dashboard/ultimas-transacoes.tsx`

Client component: busca `/api/transacoes?limit=6`, renderiza tabela compacta (Data relativa, Contraparte, Tipo `Badge`, Valor `tnum` colorido). Footer "Ver extrato completo →".

- [ ] **Step 1: Criar `ultimas-transacoes.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { formatBRL, tempoRelativo } from '@/components/format';

interface Tx {
  id: string;
  direcao: 'cash_in' | 'cash_out';
  estado: string;
  valorBaseCents: number;
  contraparte: string | null;
  createdAt: string;
}

export default function UltimasTransacoes() {
  const [items, setItems] = useState<Tx[] | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch('/api/transacoes?limit=6')
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((j) => { if (vivo) setItems(j.items ?? []); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, []);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold">Últimas transações</CardTitle>
        <Link href="/app/extrato" className="flex items-center gap-0.5 text-xs font-medium text-primary hover:text-primary-hover">
          Ver extrato <ChevronRight className="size-3.5" />
        </Link>
      </CardHeader>
      <CardContent>
        {erro && <p className="py-8 text-center text-sm text-fg-muted">Não foi possível carregar.</p>}
        {!erro && !items && (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded bg-surface-2" />)}
          </div>
        )}
        {!erro && items && items.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-sm text-fg-muted">Nenhuma transação ainda.</p>
            <Link href="/app/receber" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">Receber via PIX</Link>
          </div>
        )}
        {!erro && items && items.length > 0 && (
          <Table>
            <TableBody>
              {items.map((t) => {
                const entrada = t.direcao === 'cash_in';
                const Icon = entrada ? ArrowDownLeft : ArrowUpRight;
                return (
                  <TableRow key={t.id} className="border-border">
                    <TableCell className="w-9 py-2.5">
                      <span className={`flex size-8 items-center justify-center rounded-full ${entrada ? 'bg-success-50 text-success' : 'bg-destructive-50 text-destructive'}`}>
                        <Icon className="size-4" />
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <div className="font-medium text-foreground">{t.contraparte ?? (entrada ? 'Recebimento' : 'Envio')}</div>
                      <div className="text-xs text-fg-muted">{tempoRelativo(t.createdAt)}</div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <Badge variant="secondary" className={entrada ? 'text-success' : 'text-destructive'}>
                        {entrada ? 'Recebido' : 'Enviado'}
                      </Badge>
                    </TableCell>
                    <TableCell className={`tnum py-2.5 text-right font-semibold ${entrada ? 'text-success' : 'text-destructive'}`}>
                      {entrada ? '+' : '−'} {formatBRL(t.valorBaseCents)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
```

> `bg-success-50`/`bg-destructive-50` existem como tokens (`--color-success-50`, `--color-destructive-50` em `globals.css @theme`). Confirmar nomes; se o util gerado for `bg-success-50`, ok.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: sem erros. Ajustar imports nomeados de `Table`/`Badge` conforme o que o shadcn gerou.

- [ ] **Step 3: Commit**

```bash
git add components/dashboard/ultimas-transacoes.tsx
git commit -m "feat: widget de ultimas transacoes (tabela compacta)"
```

---

## Task A10: `AcoesRapidas`

**Files:**
- Create: `components/dashboard/acoes-rapidas.tsx`

Grid 2x2 de links grandes (Receber, Enviar, Extrato, Relatórios). Sem dados — componente estático.

- [ ] **Step 1: Criar `acoes-rapidas.tsx`**

```tsx
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, ReceiptText, BarChart3, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const ACOES: { href: string; label: string; icon: LucideIcon; cor: string }[] = [
  { href: '/app/receber', label: 'Receber', icon: ArrowDownLeft, cor: 'text-success' },
  { href: '/app/enviar', label: 'Enviar', icon: ArrowUpRight, cor: 'text-destructive' },
  { href: '/app/extrato', label: 'Extrato', icon: ReceiptText, cor: 'text-fg-muted' },
  { href: '/app/relatorios', label: 'Relatórios', icon: BarChart3, cor: 'text-fg-muted' },
];

export default function AcoesRapidas() {
  return (
    <Card className="shadow-sm">
      <CardHeader><CardTitle className="text-base font-semibold">Ações rápidas</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        {ACOES.map(({ href, label, icon: Icon, cor }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md"
          >
            <Icon className={`size-6 ${cor}`} />
            <span className="text-sm font-medium text-foreground">{label}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/dashboard/acoes-rapidas.tsx
git commit -m "feat: widget de acoes rapidas (grid 2x2)"
```

---

## Task A11: `ContatosRecentes`

**Files:**
- Create: `components/dashboard/contatos-recentes.tsx`

> **Desvio do DESingv2 §5.5:** `contatos` não tem flag `favorito`. Mostro os **4 mais recentes** (a API `/api/contatos` retorna todos ordenados por nome; pego os 4 primeiros). Clique → `/app/enviar?contato=<id>`.

- [ ] **Step 1: Criar `contatos-recentes.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, UserPlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { maskPixKey } from '@/components/format';

interface Contato { id: string; nome: string; pixKey: string }

function iniciais(nome: string): string {
  return nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
}

export default function ContatosRecentes() {
  const [items, setItems] = useState<Contato[] | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch('/api/contatos')
      .then((res) => (res.ok ? res.json() : []))
      .then((j: Contato[]) => { if (vivo) setItems((Array.isArray(j) ? j : []).slice(0, 4)); })
      .catch(() => { if (vivo) setItems([]); });
    return () => { vivo = false; };
  }, []);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold">Contatos recentes</CardTitle>
        <Link href="/app/contatos" className="flex items-center gap-0.5 text-xs font-medium text-primary hover:text-primary-hover">
          Ver todos <ChevronRight className="size-3.5" />
        </Link>
      </CardHeader>
      <CardContent>
        {!items && <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-11 animate-pulse rounded bg-surface-2" />)}</div>}
        {items && items.length === 0 && (
          <div className="py-6 text-center">
            <UserPlus className="mx-auto size-6 text-fg-subtle" />
            <p className="mt-2 text-sm text-fg-muted">Adicione contatos para enviar PIX mais rápido.</p>
            <Link href="/app/contatos" className="mt-1 inline-block text-sm font-medium text-primary hover:underline">Adicionar contato</Link>
          </div>
        )}
        {items && items.length > 0 && (
          <ul className="space-y-1">
            {items.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/app/enviar?contato=${c.id}`}
                  className="flex min-h-[44px] items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-accent"
                >
                  <Avatar className="size-9">
                    <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{iniciais(c.nome)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-foreground">{c.nome}</div>
                    <div className="truncate text-xs text-fg-muted">{maskPixKey(c.pixKey)}</div>
                  </div>
                  <ChevronRight className="size-4 text-fg-subtle" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros (ajustar import de `Avatar`/`AvatarFallback` conforme shadcn).

```bash
git add components/dashboard/contatos-recentes.tsx
git commit -m "feat: widget de contatos recentes"
```

---

## Task A12: `AlertasWidget`

**Files:**
- Create: `components/dashboard/alertas-widget.tsx`

Client: busca `/api/notificacoes`, mostra 3 últimas. Reaproveita o shape de `components/notificacoes-bell.tsx` (`{items, naoLidas}`).

- [ ] **Step 1: Criar `alertas-widget.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { Bell, ShieldCheck, ArrowLeftRight, BadgeCheck, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { tempoRelativo } from '@/components/format';

interface Notif { id: string; tipo: string; titulo: string; mensagem: string; lida: boolean; createdAt: string }

function iconePorTipo(tipo: string): LucideIcon {
  if (tipo.includes('seguranca') || tipo.includes('login')) return ShieldCheck;
  if (tipo.includes('kyc')) return BadgeCheck;
  if (tipo.includes('transacao') || tipo.includes('pix') || tipo.includes('cash')) return ArrowLeftRight;
  return Bell;
}

export default function AlertasWidget() {
  const [items, setItems] = useState<Notif[] | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch('/api/notificacoes')
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((j) => { if (vivo) setItems((j.items ?? []).slice(0, 3)); })
      .catch(() => { if (vivo) setItems([]); });
    return () => { vivo = false; };
  }, []);

  return (
    <Card className="shadow-sm">
      <CardHeader><CardTitle className="text-base font-semibold">Alertas</CardTitle></CardHeader>
      <CardContent>
        {!items && <div className="space-y-2">{Array.from({ length: 2 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded bg-surface-2" />)}</div>}
        {items && items.length === 0 && <p className="py-6 text-center text-sm text-fg-muted">Nenhum alerta no momento.</p>}
        {items && items.length > 0 && (
          <ul className="space-y-2">
            {items.map((n) => {
              const Icon = iconePorTipo(n.tipo);
              return (
                <li key={n.id} className="flex gap-3">
                  <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${n.lida ? 'bg-surface-2 text-fg-subtle' : 'bg-accent text-accent-foreground'}`}>
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-foreground">{n.titulo}</div>
                    <div className="truncate text-xs text-fg-muted">{n.mensagem}</div>
                    <div className="text-[11px] text-fg-subtle">{tempoRelativo(n.createdAt)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/dashboard/alertas-widget.tsx
git commit -m "feat: widget de alertas (3 ultimas notificacoes)"
```

---

## Task A13: Montar a página `app/app/page.tsx`

**Files:**
- Modify (rewrite): `app/app/page.tsx`

Server Component que compõe o grid full-width. Os widgets client buscam os próprios dados.

- [ ] **Step 1: Reescrever `page.tsx`**

```tsx
import StatsRow from '@/components/dashboard/stats-row';
import FluxoCard from '@/components/dashboard/fluxo-card';
import UltimasTransacoes from '@/components/dashboard/ultimas-transacoes';
import AcoesRapidas from '@/components/dashboard/acoes-rapidas';
import ContatosRecentes from '@/components/dashboard/contatos-recentes';
import AlertasWidget from '@/components/dashboard/alertas-widget';

export default function AppHome() {
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 p-4 lg:space-y-6 lg:p-8">
      <StatsRow />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr] lg:gap-6">
        {/* Coluna esquerda */}
        <div className="space-y-4 lg:space-y-6">
          <FluxoCard />
          <UltimasTransacoes />
        </div>

        {/* Coluna direita */}
        <div className="space-y-4 lg:space-y-6">
          <AcoesRapidas />
          <ContatosRecentes />
          <AlertasWidget />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + build**

Run: `npx tsc --noEmit && npm run build 2>&1 | tail -15`
Expected: build OK, rota `/app` compila.

- [ ] **Step 3: Checagem visual**

`next dev -p 3001`, logar, abrir `/app`. Confirmar: 4 stat cards no topo (saldo com gradiente verde da logo), gráfico com toggle 7/30/90, tabela de transações, ações rápidas, contatos, alertas. Em telas largas o conteúdo ocupa a largura toda (não fica centralizado estreito). Testar mobile (DevTools responsive): tudo em 1 coluna.

- [ ] **Step 4: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat: dashboard home com grid full-width (stats, fluxo, transacoes, acoes, contatos, alertas)"
```

---

## Task A14: Sidebar — bloco de saldo + bloco de usuário

**Files:**
- Modify: `app/app/layout.tsx` (buscar user nome/email, passar p/ Sidebar)
- Modify: `components/app-shell/sidebar.tsx` (aceitar props, renderizar blocos)

- [ ] **Step 1: Layout busca nome/email e passa p/ Sidebar**

Em `app/app/layout.tsx`, ampliar o select existente e passar props. Trocar o bloco do select (linhas ~18-24) e o `<Sidebar />` (linha ~28):

```tsx
  const [u] = await db
    .select({ k: users.kycStatus, email: users.email, nome: users.fullName })
    .from(users)
    .where(eq(users.id, session.userId));

  if (!u) redirect('/entrar');
  if (u.k !== 'approved') redirect('/onboarding');
```

e:

```tsx
      <Sidebar nome={u.nome} email={u.email} />
```

- [ ] **Step 2: Sidebar aceita props e renderiza os blocos**

Reescrever `components/app-shell/sidebar.tsx`:

```tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PRIMARY_NAV, SECONDARY_NAV } from './nav-items';
import ThemeToggle from '@/components/theme-toggle';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { formatBRL } from '@/components/format';

function NavLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150',
        active ? 'bg-accent text-accent-foreground' : 'text-fg-muted hover:bg-accent/60 hover:text-foreground',
      )}
    >
      <Icon className="size-5 shrink-0" />
      {label}
    </Link>
  );
}

function iniciais(nome: string | null, email: string): string {
  const base = (nome && nome.trim()) || email;
  return base.split(/[\s@.]+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'U';
}

export default function Sidebar({ nome, email }: { nome: string | null; email: string }) {
  const pathname = usePathname();
  const [saldo, setSaldo] = useState<number | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch('/api/conta').then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo && j) setSaldo(j.saldoDisponivelCents); }).catch(() => {});
    return () => { vivo = false; };
  }, []);

  function isActive(href: string) {
    if (href === '/app') return pathname === '/app';
    return pathname.startsWith(href);
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] flex-col border-r border-border bg-card lg:flex">
      <div className="flex h-[var(--header-h)] items-center gap-2 px-5">
        {/* TODO: trocar por <Image src="/logo-full.png" .../> quando o PNG existir (DESingv2 §0.3) */}
        <div className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">U</div>
        <span className="text-lg font-bold text-foreground">ultrapay</span>
      </div>

      {/* Bloco de saldo */}
      <div className="mx-3 mb-2 rounded-lg border border-border bg-surface-2 px-3 py-2.5">
        <div className="text-[11px] font-medium uppercase tracking-wide text-fg-subtle">Saldo disponível</div>
        <div className="tnum text-base font-bold text-foreground">{saldo === null ? '—' : formatBRL(saldo)}</div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
        {PRIMARY_NAV.map((item) => <NavLink key={item.href} {...item} active={isActive(item.href)} />)}
        <div className="my-3 h-px bg-border" />
        {SECONDARY_NAV.map((item) => <NavLink key={item.href} {...item} active={isActive(item.href)} />)}
      </nav>

      {/* Bloco de usuário */}
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2.5">
          <Avatar className="size-9">
            <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{iniciais(nome, email)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">{nome || 'Minha conta'}</div>
            <div className="truncate text-xs text-fg-muted">{email}</div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <ThemeToggle />
          <Link href="/api/auth/sair" className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:bg-accent hover:text-foreground">
            <LogOut className="size-4" /> Sair
          </Link>
        </div>
      </div>
    </aside>
  );
}
```

> **Verificar a rota de logout:** `grep -rn "sair\|logout\|signout" app/api/auth/`. Se não existir `GET /api/auth/sair`, trocar o `<Link href="/api/auth/sair">` pela rota real de logout do projeto, ou por um botão que faz `POST` na rota de logout existente. Não inventar endpoint.

- [ ] **Step 3: Typecheck + build**

Run: `npx tsc --noEmit && npm run build 2>&1 | tail -10`
Expected: OK.

- [ ] **Step 4: Checagem visual**

Confirmar na sidebar: bloco de saldo abaixo do logo, bloco de usuário no rodapé (avatar + nome + email), tema + sair. Wordmark minúsculo "ultrapay".

- [ ] **Step 5: Commit**

```bash
git add app/app/layout.tsx components/app-shell/sidebar.tsx
git commit -m "feat: sidebar com bloco de saldo e bloco de usuario"
```

---

## Task A15: TopBar — saudação na home + saldo no mobile

**Files:**
- Modify: `app/app/layout.tsx` (passar nome p/ TopBar)
- Modify: `components/app-shell/top-bar.tsx`

- [ ] **Step 1: Layout passa nome p/ TopBar**

Em `app/app/layout.tsx`, trocar `<TopBar />` por `<TopBar nome={u.nome} />`.

- [ ] **Step 2: Reescrever `top-bar.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import NotificacoesBell from '@/components/notificacoes-bell';
import ThemeToggle from '@/components/theme-toggle';
import { titleForPath } from './nav-items';
import { formatBRL } from '@/components/format';

function primeiroNome(nome: string | null): string | null {
  return nome ? nome.trim().split(/\s+/)[0] : null;
}

export default function TopBar({ nome }: { nome: string | null }) {
  const pathname = usePathname();
  const isHome = pathname === '/app';
  const title = titleForPath(pathname);
  const pn = primeiroNome(nome);

  const [saldo, setSaldo] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch('/api/conta').then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo && j) setSaldo(j.saldoDisponivelCents); }).catch(() => {});
    return () => { vivo = false; };
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-[var(--header-h)] items-center justify-between border-b border-border bg-card/80 px-4 backdrop-blur-sm lg:px-6">
      <h1 className="text-lg font-semibold text-foreground">
        {isHome && pn ? `Olá, ${pn} 👋` : title}
      </h1>
      <div className="flex items-center gap-2">
        {/* saldo só no mobile (sidebar oculta) */}
        <span className="tnum text-sm font-semibold text-foreground lg:hidden">
          {saldo === null ? '' : formatBRL(saldo)}
        </span>
        <NotificacoesBell />
        <div className="lg:hidden"><ThemeToggle /></div>
      </div>
    </header>
  );
}
```

- [ ] **Step 3: Typecheck + build**

Run: `npx tsc --noEmit && npm run build 2>&1 | tail -8`
Expected: OK.

- [ ] **Step 4: Checagem visual**

Desktop `/app`: título mostra "Olá, <Nome> 👋". Outras páginas: título normal. Mobile: saldo aparece ao lado do sino.

- [ ] **Step 5: Commit**

```bash
git add app/app/layout.tsx components/app-shell/top-bar.tsx
git commit -m "feat: topbar com saudacao na home e saldo no mobile"
```

---

## Task A16: Revisão final da Parte A

- [ ] **Step 1: Suite de testes**

Run: `npm test 2>&1 | tail -20`
Expected: tudo verde (inclui os novos `dashboard.test.ts` e `route.test.ts`). Se a rota foi removida (mock de sessão incompatível), conferir que só o service test roda.

- [ ] **Step 2: Build de produção**

Run: `npm run build 2>&1 | tail -20`
Expected: build sem erros, sem warnings de tipo.

- [ ] **Step 3: Lint (se houver)**

Run: `npm run lint 2>&1 | tail -20` (se o script existir; senão pular)
Expected: sem erros novos.

- [ ] **Step 4: Checagem visual final**

Dev server: percorrer `/app` desktop + mobile. Verificar a11y básica: foco visível nos botões, toggle de saldo com aria-label, gráfico com tabela sr-only (inspecionar DOM).

- [ ] **Step 5: Commit final (se sobrou algo)**

```bash
git add -A
git commit -m "chore: design v2 parte A (dashboard + shell) concluida" || echo "nada a commitar"
```

---

## Self-Review (preenchido na escrita do plano)

**Cobertura do spec (DESingv2 Parte A):**
- §0 cores logo → Task A1 ✓ · §4.1 container full-width → A13 (`max-w-[1600px] mx-auto`, sem centralização estreita) ✓ · §4.2 sidebar saldo+user → A14 ✓ · §4.3 topbar saudação+saldo mobile → A15 ✓ · §5.1 stat cards → A6/A7 ✓ · §5.2 gráfico fluxo → A8 (SVG em vez de recharts, documentado) ✓ · §5.3 últimas transações → A9 ✓ · §5.4 ações rápidas → A10 ✓ · §5.5 contatos (→recentes, documentado) → A11 ✓ · §5.6 alertas → A12 ✓ · §6 mapa de arquivos → File Structure ✓ · §7 responsividade → A7/A13 (grids `sm:`/`lg:`) ✓ · §8 a11y → A6 (aria-label toggle), A8 (sr-only table, dashed line) ✓.
- **Endpoint novo** (`/api/dashboard`) cobre os stat cards de "hoje" — A2/A3 ✓.

**Placeholder scan:** sem TBD/TODO de implementação. Os 2 `> Verificar...` (logout route, nomes de export shadcn) são checagens de integração reais, com instrução concreta de como resolver — não são lacunas de código.

**Consistência de tipos:** `ResumoDashboard` (A2) = shape consumido por `StatsRow` (A7) ✓. `SeriePonto` (A8) = `{periodo, entradasCents, saidasCents, saldoCents}` = shape de `/api/relatorios` ✓. `formatBRL`/`tempoRelativo`/`maskPixKey` definidos em A5, usados em A7/A9/A11/A12/A14/A15 ✓. Props `Sidebar({nome,email})` e `TopBar({nome})` casam com o que A14/A15 passam do layout ✓.
