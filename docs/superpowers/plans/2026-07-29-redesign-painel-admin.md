# Redesign Profissional do Painel Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar TODO o painel `/admin/*` (16 rotas) ao mesmo nível visual e de densidade funcional do painel `/app/*` pós-Plano-5 — tema escuro cinematográfico, componentes do design system (`StatCard`, `PageHeader`, `DataTable`, `EmptyState`, `TrendChart`), navegação mobile completa, mais gráficos/relatórios reais, e 3 funções administrativas novas (Auditoria, Relatórios/Exportação, Painel-visão-geral com séries temporais) — sem quebrar nenhum fluxo existente.

**Architecture:** Redesign incremental por página (nunca big-bang), igual ao Plano 5 que já elevou `/app/*`. Fase 0 constrói a fundação compartilhada (shell escuro + mobile, serviço de métricas com séries temporais, 2 funções administrativas novas). Fase 1 reskina cada uma das 16 rotas admin reaproveitando os componentes de `src/components/ui-pro/*` que já existem (não recriar — só adotar). Fase 2 é a varredura final com screenshots mobile+desktop.

**Tech Stack:** Os já existentes: Tailwind (tokens semânticos `bg-card`/`border-border`/`text-foreground` já usados em todo `/admin/*`), `recharts` (já em `admin.index.tsx`), `lucide-react`, `sonner`, TanStack Query/Router, `framer-motion` (via `motion/react`, já usado em `StatCard`/`PainelShell`). Componentes de design system já prontos e SEM MUDANÇA nesta plano: `@/components/ui-pro/{StatCard,PageHeader,EmptyState,DataTable,TrendChart,SkeletonBlock}`.

## Global Constraints

- **Zero mudança de comportamento/funcionalidade** nas tasks de puro redesign (5 a 16) — só apresentação. Toda a lógica de query/mutation/validação existente é preservada byte-a-byte; só o JSX de apresentação muda. Bug funcional achado durante o redesign vira nota separada no relatório da task, nunca entra no diff da task.
- **Mobile-first obrigatório:** todo componente novo/alterado valida em viewport 390px ANTES de desktop (mesma regra do Plano 5, painel admin hoje NÃO tem nav mobile nenhuma — gap real).
- **Tema:** o painel admin passa a forçar dark E o escopo visual `.lp-cinematic`, EXATAMENTE como `PainelShell.tsx:219` faz hoje (`<div className="lp-cinematic min-h-dvh overflow-x-hidden bg-[#050505] text-white">` + `document.documentElement.classList.add('dark')`). `.lp-cinematic` é a classe que troca a fonte de Sora/Inter pra Geist/Geist Mono só dentro do escopo `/app` (definida em `src/styles.css:199-211`) — SEM essa classe o admin continuaria com fonte errada mesmo com `dark` ativo. Confirmado por leitura de `src/styles.css` antes de escrever este plano: a Task 1 original tinha esse bug (usava `bg-background text-foreground` genérico) e já foi corrigida no código abaixo.
- **Reuso, não recriação:** `StatCard`, `PageHeader`, `EmptyState`, `DataTable`, `TrendChart` já existem em `src/components/ui-pro/` (usados no Plano 5) e já atendem ao checklist de polimento de `make-interfaces-feel-better` (tabular-nums nos valores do `StatCard`, skeleton nos estados de loading do `DataTable`, animação de entrada com framer-motion). Este plano CONSOME esses componentes — não os duplica nem cria variantes admin-only.
- **Skills de design que regem este plano:** aplicadas na íntegra — `make-interfaces-feel-better` (checklist de polimento: concentric border-radius, tabular-nums, scale-on-press `0.96`, shadows sobre borders, stagger em entradas, hit area 40×40) e `redesign-existing-projects` (auditoria de projeto existente: trabalhar com o stack atual, upgrades cirúrgicos, nunca reescrever do zero) — ambas cabem porque isto é um redesign de produto já existente e já com marca definida. `typography-system`/`color-system` entram só como AUDITORIA de contraste/hierarquia sobre os tokens já existentes em `src/styles.css` (Task 17), não como recriação de escala tipográfica ou paleta nova. **Deliberadamente NÃO aplicadas:** as diretrizes greenfield de `frontend-design`/`high-end-visual-design`/`design-taste-frontend` que mandam trocar fontes (banem Inter, exigem Geist/Satoshi/Cabinet Grotesk), inventar arquétipo visual novo por gauge, ou introduzir GSAP/ThreeJS/bento-2.0/glassmorphism pesado — o pedido explícito do usuário é "o MESMO design do dash do usuário", ou seja, herdar o `.lp-cinematic` já construído (laranja `#FF6A00`/preto `#050505`, Geist, componentes `ui-pro` já existentes), não inventar uma estética nova. Onde essas skills sugerem técnicas pontuais compatíveis com a marca atual (double-bezel sutil em cards, sombras coloridas em vez de pretas puras, spring physics em vez de linear) — Task 17 avalia caso a caso, sem contrariar a marca.
- **`adminMiddleware` + `adminAudit`:** toda rota/função nova (Auditoria, Relatórios) segue o padrão já estabelecido em `src/lib/api/admin.functions.ts` — `createServerFn().middleware([adminMiddleware])`, mutações relevantes chamam `adminAudit(...)`.
- **Migração de banco:** só a Task 3 (Auditoria) precisa de índice novo (a tabela de audit log já existe — ver Task 3). Nenhuma outra task deste plano toca schema.
- **Deploy por task concluída**, igual ao padrão do resto do projeto: `npx vercel deploy --prod --yes` da raiz do repo, depois smoke test (`curl` na rota alterada).
- **Baseline de typecheck:** `npx tsc --noEmit` tem 24 erros pré-existentes sem relação com este trabalho (ver `CLAUDE.md`) — cada task deve manter a contagem em 24, nunca introduzir novo erro.

---

## Fase 0 — Fundação

### Task 1: AdminShell — tema escuro cinematográfico + navegação mobile completa

**Files:**
- Modify: `src/components/admin/AdminShell.tsx` (reescrita completa — hoje é um wrapper simples de 45 linhas, sem tema forçado e sem navegação mobile)
- Test: `src/components/admin/AdminShell.test.tsx` (novo)

**Interfaces:**
- Consumes: `getAdminFn` de `@/lib/api/admin.functions` (já existe, retorna `{userId, role}` — não usado aqui, mas `logoutFn` de `@/lib/api/auth.functions` é usado pro botão Sair, mesmo import já usado em `PainelShell.tsx`).
- Produces: `AdminShell` continua exportando o mesmo componente `{children: ReactNode}` — NENHUMA rota existente muda de import. `NAV` (array `{to, label, icon, enabled}`) continua export-local, mas ganha um 15º item: `{ to: '/admin/relatorios', label: 'Relatórios', icon: FileBarChart, enabled: true }` e o item `Auditoria` que hoje está `enabled: false` vira `enabled: true` com `to: '/admin/auditoria'` (rotas criadas nas Tasks 3 e 4).

Hoje o `AdminShell` (lido em `src/components/admin/AdminShell.tsx`) é:
```tsx
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { LayoutDashboard, Users, Percent, Bell, ShieldCheck, Gift, Coins, Settings, ArrowLeftRight, MessageCircle, Send, Trophy, KeyRound, CreditCard, Download, Megaphone } from 'lucide-react';

const NAV = [
  { to: '/admin', label: 'Visão geral', icon: LayoutDashboard, enabled: true },
  { to: '/admin/usuarios', label: 'Usuários', icon: Users, enabled: true },
  { to: '/admin/transacoes', label: 'Transações', icon: ArrowLeftRight, enabled: true },
  { to: '/admin/afiliados', label: 'Afiliados', icon: Gift, enabled: true },
  { to: '/admin/taxas', label: 'Taxas', icon: Percent, enabled: true },
  { to: '/admin/taxas-whatsapp', label: 'Taxas WhatsApp', icon: MessageCircle, enabled: true },
  { to: '/admin/taxas-cartao', label: 'Taxas Cartão', icon: CreditCard, enabled: true },
  { to: '/admin/envio-em-massa', label: 'Envio em Massa', icon: Send, enabled: true },
  { to: '/admin/tesouraria', label: 'Tesouraria', icon: Coins, enabled: true },
  { to: '/admin/configuracoes', label: 'Configurações', icon: Settings, enabled: true },
  { to: '/admin/integracoes', label: 'Integrações', icon: KeyRound, enabled: true },
  { to: '/admin/notificacoes-teste', label: 'Notificações', icon: Bell, enabled: true },
  { to: '/admin/vendedores-destaque', label: 'Vendedores em Destaque', icon: Trophy, enabled: true },
  { to: '/admin/scripts', label: 'Scripts', icon: Download, enabled: true },
  { to: '/admin/avisos', label: 'Avisos', icon: Megaphone, enabled: true },
  { to: '#', label: 'Auditoria', icon: ShieldCheck, enabled: false },
];

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted/20">
      <div className="mx-auto flex max-w-[1500px] gap-6 p-4 lg:p-8">
        <aside className="hidden w-56 shrink-0 lg:block">
          <p className="mb-4 px-2 text-lg font-bold text-foreground">LaranjaPay <span className="text-muted-foreground">Admin</span></p>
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

Problemas que esta task resolve: (1) sem tema forçado — some se o usuário nunca visitou `/app` antes; (2) sidebar `hidden ... lg:block` sem NENHUMA alternativa mobile — abaixo de 1024px o admin não tem navegação nenhuma, só o conteúdo; (3) sem topbar, sem botão de sair, sem indicação de qual página está ativa; (4) sem collapse (ocupa 224px fixos sempre).

- [ ] **Step 1: Escrever o teste do comportamento novo**

```tsx
// src/components/admin/AdminShell.test.tsx
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { RouterProvider, createRouter, createRootRoute, createRoute } from '@tanstack/react-router';
import { AdminShell } from './AdminShell';

function renderShell() {
  const rootRoute = createRootRoute({
    component: () => <AdminShell><p>conteúdo da página</p></AdminShell>,
  });
  const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: () => null });
  const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute]), history: undefined });
  return render(<RouterProvider router={router} />);
}

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove('dark');
  });

  it('força o tema dark ao montar', () => {
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    renderShell();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renderiza a navegação mobile (bottom nav) mesmo em viewport estreito', () => {
    renderShell();
    expect(screen.getAllByText('Visão geral').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Usuários').length).toBeGreaterThan(0);
  });

  it('renderiza o conteúdo passado como children', () => {
    renderShell();
    expect(screen.getByText('conteúdo da página')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/components/admin/AdminShell.test.tsx`
Expected: FAIL — `document.documentElement.classList.contains('dark')` é `false` depois do render (o componente atual não força dark), e a busca por textos da bottom nav falha porque ela não existe ainda.

- [ ] **Step 3: Reescrever `AdminShell.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import {
  LayoutDashboard, Users, Percent, Bell, ShieldCheck, Gift, Coins, Settings,
  ArrowLeftRight, MessageCircle, Send, Trophy, KeyRound, CreditCard, Download,
  Megaphone, FileBarChart, LogOut, PanelLeftClose, PanelLeftOpen, MoreHorizontal, X,
} from 'lucide-react';
import { logoutFn } from '@/lib/api/auth.functions';

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; enabled: boolean };

const NAV: NavItem[] = [
  { to: '/admin', label: 'Visão geral', icon: LayoutDashboard, enabled: true },
  { to: '/admin/usuarios', label: 'Usuários', icon: Users, enabled: true },
  { to: '/admin/transacoes', label: 'Transações', icon: ArrowLeftRight, enabled: true },
  { to: '/admin/relatorios', label: 'Relatórios', icon: FileBarChart, enabled: true },
  { to: '/admin/afiliados', label: 'Afiliados', icon: Gift, enabled: true },
  { to: '/admin/taxas', label: 'Taxas', icon: Percent, enabled: true },
  { to: '/admin/taxas-whatsapp', label: 'Taxas WhatsApp', icon: MessageCircle, enabled: true },
  { to: '/admin/taxas-cartao', label: 'Taxas Cartão', icon: CreditCard, enabled: true },
  { to: '/admin/envio-em-massa', label: 'Envio em Massa', icon: Send, enabled: true },
  { to: '/admin/tesouraria', label: 'Tesouraria', icon: Coins, enabled: true },
  { to: '/admin/configuracoes', label: 'Configurações', icon: Settings, enabled: true },
  { to: '/admin/integracoes', label: 'Integrações', icon: KeyRound, enabled: true },
  { to: '/admin/notificacoes-teste', label: 'Notificações', icon: Bell, enabled: true },
  { to: '/admin/vendedores-destaque', label: 'Vendedores em Destaque', icon: Trophy, enabled: true },
  { to: '/admin/scripts', label: 'Scripts', icon: Download, enabled: true },
  { to: '/admin/avisos', label: 'Avisos', icon: Megaphone, enabled: true },
  { to: '/admin/auditoria', label: 'Auditoria', icon: ShieldCheck, enabled: true },
];

const MOBILE_PRIMARY: NavItem[] = [NAV[0], NAV[1], NAV[2], NAV[3]];

const PAGE_TITLES: Record<string, string> = Object.fromEntries(NAV.map((n) => [n.to, n.label]));

export function AdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const title = PAGE_TITLES[pathname] ?? 'Admin';
  const contentPad = collapsed ? 'lg:pl-20' : 'lg:pl-64';

  async function handleLogout() {
    await logoutFn();
    navigate({ to: '/' });
  }

  return (
    <div className="lp-cinematic min-h-dvh overflow-x-hidden bg-[#050505] text-white">
      {/* Sidebar desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-white/[0.06] bg-black/40 backdrop-blur-xl transition-[width] duration-300 lg:flex ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-white/[0.06] px-4">
          {!collapsed && (
            <p className="truncate text-base font-bold text-white">
              LaranjaPay <span className="text-white/40">Admin</span>
            </p>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="ml-auto grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/50 hover:bg-white/[0.06] hover:text-white"
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.map((n) => {
            const active = pathname === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                title={collapsed ? n.label : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                  active ? 'bg-white/[0.06] text-white' : 'text-white/55 hover:bg-white/[0.03] hover:text-white'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <n.icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-lp-orange' : ''}`} />
                {!collapsed && <span className="truncate">{n.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.06] p-3">
          <button
            onClick={handleLogout}
            title={collapsed ? 'Sair' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.04] hover:text-white ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && 'Sair'}
          </button>
        </div>
      </aside>

      {/* Topbar */}
      <header
        className={`sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] bg-black/40 px-4 backdrop-blur-xl transition-[padding] duration-300 ${contentPad}`}
      >
        <h1 className="truncate text-base font-medium tracking-tight sm:text-lg">{title}</h1>
        <button
          onClick={handleLogout}
          className="grid h-9 w-9 place-items-center rounded-full text-white/60 hover:bg-white/[0.06] hover:text-white lg:hidden"
          title="Sair"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      <main className={`px-4 pb-28 pt-6 transition-[padding] duration-300 lg:px-8 lg:pb-12 ${contentPad}`}>
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>

      {/* Nav mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-black/70 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {MOBILE_PRIMARY.map((n) => {
            const active = pathname === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors active:scale-[0.96] ${
                  active ? 'text-white' : 'text-white/55 hover:text-white'
                }`}
              >
                <span className={`grid h-9 w-9 place-items-center rounded-full ${active ? 'text-lp-orange' : ''}`}>
                  <n.icon className="h-5 w-5" />
                </span>
                {n.label}
              </Link>
            );
          })}
          <button
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-white/55 hover:text-white"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full">
              <MoreHorizontal className="h-5 w-5" />
            </span>
            Mais
          </button>
        </div>
      </nav>

      {/* Sheet "Mais" mobile — resto do menu */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-white/[0.08] bg-[#0a0a0a] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Mais opções</p>
              <button onClick={() => setMoreOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/[0.06]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {NAV.filter((n) => !MOBILE_PRIMARY.includes(n)).map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  onClick={() => setMoreOpen(false)}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] p-3 text-center text-[11px] font-medium text-white/70 hover:bg-white/[0.04] hover:text-white"
                >
                  <n.icon className="h-5 w-5 text-lp-orange" />
                  <span className="leading-tight">{n.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run src/components/admin/AdminShell.test.tsx`
Expected: PASS (3/3)

- [ ] **Step 5: Validar viewport mobile manualmente**

Suba o dev server (`npx vite dev`), abra `/admin` em viewport 390px (DevTools ou Playwright `browser_resize`), confirme: bottom nav com 5 itens visível, "Mais" abre sheet com o resto do menu, sidebar desktop ausente. Em 1280px: sidebar visível, bottom nav ausente (`lg:hidden`), collapse funciona.

- [ ] **Step 6: Commit**

```bash
git add src/components/admin/AdminShell.tsx src/components/admin/AdminShell.test.tsx
git commit -m "feat(admin): shell com tema escuro forçado + navegação mobile completa"
```

---

### Task 2: Serviço de métricas — séries temporais e receita por carteira

**Files:**
- Modify: `src/services/admin/metrics.ts:1-155` (adicionar 2 funções novas, sem tocar nas existentes)
- Test: `src/services/admin/metrics.test.ts` (adicionar casos novos ao arquivo existente)
- Create: `src/lib/api/admin-metrics-series.functions.ts`

**Interfaces:**
- Consumes: `AnyDb`/`DB` de `@/db/client`, `transacoes` de `@/db/schema`, `Periodo`/`resolveJanelas` já exportados de `metrics.ts`.
- Produces: `obterSerieTemporalAdmin(db, periodo): Promise<SerieTemporalPonto[]>` onde `SerieTemporalPonto = { data: string; entradasCents: number; saidasCents: number; taxasCents: number }` (um ponto por dia dentro da janela do período); `obterReceitaPorCarteira(db, periodo): Promise<ReceitaPorCarteira[]>` onde `ReceitaPorCarteira = { wallet: string; receitaCents: number; volumeCents: number }`. Consumidas pela Task 5 (Visão geral) via `getAdminSeriesFn`/`getAdminReceitaPorCarteiraFn`.

O arquivo atual `src/services/admin/metrics.ts` já tem `resolveJanelas(periodo, agora)` retornando `{ atual: {inicio, fim}, anterior }` e helpers `somaDirecao`, `somaTaxas`, etc. — reaproveitados aqui, não recriados.

- [ ] **Step 1: Escrever o teste das duas funções novas**

```ts
// adicionar ao final de src/services/admin/metrics.test.ts (arquivo já existe com describe('metrics admin', ...) no topo — usar o mesmo padrão de setup: testDb, ensureMigrated, truncateAll, createUser/criar transação helpers já usados nos testes existentes desse arquivo)
import { obterSerieTemporalAdmin, obterReceitaPorCarteira } from './metrics';

describe('obterSerieTemporalAdmin', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna um ponto por dia dentro da janela, com entradas/saídas/taxas somadas', async () => {
    const { user } = await createUser({});
    await criarTransacaoTeste(testDb, { userId: user.id, direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 500 });
    await criarTransacaoTeste(testDb, { userId: user.id, direcao: 'cash_out', valorBaseCents: 3000, taxaCents: 100 });

    const serie = await obterSerieTemporalAdmin(testDb, '7d');
    expect(serie.length).toBeGreaterThan(0);
    const hoje = serie[serie.length - 1];
    expect(hoje.entradasCents).toBe(10000);
    expect(hoje.saidasCents).toBe(3000);
    expect(hoje.taxasCents).toBe(600);
  });

  it("período 'total' retorna série vazia sem lançar (sem janela fixa pra agrupar por dia)", async () => {
    const serie = await obterSerieTemporalAdmin(testDb, 'total');
    expect(Array.isArray(serie)).toBe(true);
  });
});

describe('obterReceitaPorCarteira', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('agrupa receita de taxas e volume por carteira (provider)', async () => {
    const { user } = await createUser({});
    await criarTransacaoTeste(testDb, { userId: user.id, direcao: 'cash_in', provider: 'onlyup', valorBaseCents: 10000, taxaCents: 500 });
    await criarTransacaoTeste(testDb, { userId: user.id, direcao: 'cash_in', provider: 'asaas', valorBaseCents: 20000, taxaCents: 800 });

    const receita = await obterReceitaPorCarteira(testDb, '30d');
    const onlyup = receita.find((r) => r.wallet === 'onlyup');
    const asaas = receita.find((r) => r.wallet === 'asaas');
    expect(onlyup?.receitaCents).toBe(500);
    expect(onlyup?.volumeCents).toBe(10000);
    expect(asaas?.receitaCents).toBe(800);
    expect(asaas?.volumeCents).toBe(20000);
  });
});
```

Se o arquivo `metrics.test.ts` ainda não tiver um helper `criarTransacaoTeste`, adicioná-lo no topo do arquivo (junto dos outros imports/helpers já existentes), inserindo direto na tabela `transacoes` com `estado: 'completed'` e `idempotencyKey` único por chamada — siga o padrão exato já usado pelos outros testes do mesmo arquivo (ler `metrics.test.ts` inteiro antes de escrever, pra copiar o helper de inserção de transação já existente em vez de recriar um diferente).

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/services/admin/metrics.test.ts`
Expected: FAIL com `obterSerieTemporalAdmin is not a function` / `obterReceitaPorCarteira is not a function`.

- [ ] **Step 3: Implementar as duas funções em `metrics.ts`**

```ts
// adicionar ao final de src/services/admin/metrics.ts (após obterMetricasAdmin)

export interface SerieTemporalPonto {
  data: string; // ISO yyyy-mm-dd
  entradasCents: number;
  saidasCents: number;
  taxasCents: number;
}

/** Série diária de entradas/saídas/taxas dentro da janela do período — alimenta o TrendChart da Visão geral. */
export async function obterSerieTemporalAdmin(db: DB, periodo: Periodo): Promise<SerieTemporalPonto[]> {
  const { atual } = resolveJanelas(periodo);
  if (!atual.inicio) return [];

  const rows = await db.execute(sql`
    select
      to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as dia,
      coalesce(sum(case when direcao = 'cash_in' then valor_base_cents else 0 end), 0)::bigint as entradas,
      coalesce(sum(case when direcao = 'cash_out' then valor_base_cents else 0 end), 0)::bigint as saidas,
      coalesce(sum(taxa_cents), 0)::bigint as taxas
    from transacoes
    where estado = 'completed' and created_at >= ${atual.inicio} and created_at < ${atual.fim}
    group by 1
    order by 1
  `);

  return (rows as unknown as { dia: string; entradas: string; saidas: string; taxas: string }[]).map((r) => ({
    data: r.dia,
    entradasCents: Number(r.entradas),
    saidasCents: Number(r.saidas),
    taxasCents: Number(r.taxas),
  }));
}

export interface ReceitaPorCarteira {
  wallet: string;
  receitaCents: number;
  volumeCents: number;
}

/** Receita de taxas e volume transacionado agrupados por carteira (provider) — alimenta o gráfico de barras por carteira. */
export async function obterReceitaPorCarteira(db: DB, periodo: Periodo): Promise<ReceitaPorCarteira[]> {
  const { atual } = resolveJanelas(periodo);
  const condicaoData = atual.inicio ? sql`and created_at >= ${atual.inicio} and created_at < ${atual.fim}` : sql`and created_at < ${atual.fim}`;

  const rows = await db.execute(sql`
    select provider as wallet,
      coalesce(sum(taxa_cents), 0)::bigint as receita,
      coalesce(sum(valor_base_cents), 0)::bigint as volume
    from transacoes
    where estado = 'completed' ${condicaoData}
    group by provider
    order by receita desc
  `);

  return (rows as unknown as { wallet: string; receita: string; volume: string }[]).map((r) => ({
    wallet: r.wallet,
    receitaCents: Number(r.receita),
    volumeCents: Number(r.volume),
  }));
}
```

Confirme no topo do arquivo que `sql` já está importado de `drizzle-orm` (ele já é usado por `somaTaxas`/`somaCusto` no mesmo arquivo — reaproveitar o import existente, não duplicar).

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/services/admin/metrics.test.ts`
Expected: PASS (todos os testes, antigos + novos)

- [ ] **Step 5: Expor via server function**

```ts
// src/lib/api/admin-metrics-series.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const periodoSchema = z.object({ periodo: z.enum(['hoje', '7d', '30d', 'total']) });

export const getAdminSeriesFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(periodoSchema)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterSerieTemporalAdmin } = await import('@/services/admin/metrics');
    return obterSerieTemporalAdmin(getDb(), data.periodo);
  });

export const getAdminReceitaPorCarteiraFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(periodoSchema)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterReceitaPorCarteira } = await import('@/services/admin/metrics');
    return obterReceitaPorCarteira(getDb(), data.periodo);
  });
```

- [ ] **Step 6: `tsc` + commit**

Run: `npx tsc --noEmit 2>&1 | grep -c "error TS"` — deve continuar 24.

```bash
git add src/services/admin/metrics.ts src/services/admin/metrics.test.ts src/lib/api/admin-metrics-series.functions.ts
git commit -m "feat(admin): série temporal diária e receita por carteira no serviço de métricas"
```

---

### Task 3: Nova função administrativa — Auditoria (viewer do log de ações admin)

**Files:**
- Create: `migrations/0095_audit_log_index.sql` (índice — a tabela já existe, ver abaixo)
- Modify: `migrations/meta/_journal.json` (nova entrada `idx: 95`, usar a mesma técnica cirúrgica documentada no histórico do projeto se houver hunks alheios no momento de aplicar esta task — checar `git diff HEAD -- migrations/meta/_journal.json` ANTES de editar)
- Create: `src/services/admin/audit.ts`
- Test: `src/services/admin/audit.test.ts`
- Create: `src/lib/api/admin-audit.functions.ts`
- Create: `src/routes/admin.auditoria.tsx`

**Interfaces:**
- Consumes: a tabela de audit log já gravada por `adminAudit(db, {actorUserId, action, resource, ip, userAgent, result})` (função já existente em `src/services/admin/access.ts`, chamada por TODAS as mutações admin do projeto até aqui). Ler `src/services/admin/access.ts` primeiro pra confirmar o nome exato da tabela e das colunas (`adminAudit` já faz `db.insert(...)` nela — copiar o nome exato de lá, não adivinhar).
- Produces: `listarAuditoria(db, {actorUserId?, action?, limit, offset}): Promise<{items: AuditLogItem[]; total: number}>` onde `AuditLogItem = {id: string; actorUserId: string; actorEmail: string | null; action: string; resource: string; ip: string; userAgent: string; result: string; createdAt: Date}` (join com `users` pelo email do ator). Consumida por `listarAuditoriaFn` (admin) e pela rota `/admin/auditoria`.

- [ ] **Step 1: Confirmar o nome da tabela de audit log**

Run: `grep -n "adminAudit\|pgTable" src/services/admin/access.ts src/db/schema/*.ts | grep -i audit`

Isso revela o nome exato da tabela (ex.: `admin_audit_log` ou similar) e suas colunas — use o nome retornado aqui em todos os passos seguintes desta task, substituindo `TABELA_AUDIT` abaixo pelo nome real encontrado.

- [ ] **Step 2: Criar o índice de performance (paginação por data é o acesso mais comum)**

```sql
-- migrations/0095_audit_log_index.sql
CREATE INDEX IF NOT EXISTS "TABELA_AUDIT_created_at_idx" ON "TABELA_AUDIT" ("created_at" DESC);
CREATE INDEX IF NOT EXISTS "TABELA_AUDIT_actor_idx" ON "TABELA_AUDIT" ("actor_user_id");
```

Registrar em `migrations/meta/_journal.json` com `idx: 95`, `tag: '0095_audit_log_index'`, seguindo o mesmo formato das entradas existentes (`{idx, version: '7', when: Date.now(), tag, breakpoints: true}`). Se houver hunks não commitados de outro trabalho nesse arquivo no momento de executar esta task, usar a técnica cirúrgica (backup do arquivo cheio em `/tmp`, reset pra versão limpa do HEAD, aplicar só a entrada desta task, commit, restaurar o backup com a entrada reaplicada por cima) — a mesma usada no histórico recente deste repo pro mesmo arquivo.

- [ ] **Step 3: Escrever o teste do serviço**

```ts
// src/services/admin/audit.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { adminAudit } from './access';
import { listarAuditoria } from './audit';

describe('listarAuditoria', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lista ações mais recentes primeiro, com email do ator', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.user.suspend', resource: 'user-123', ip: '1.1.1.1', userAgent: 'test', result: 'success' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.announcement.create', resource: 'anuncio-1', ip: '1.1.1.1', userAgent: 'test', result: 'success' });

    const { items, total } = await listarAuditoria(testDb, { limit: 10, offset: 0 });
    expect(total).toBe(2);
    expect(items[0].action).toBe('admin.announcement.create');
    expect(items[0].actorEmail).toBe(admin.email);
  });

  it('filtra por action (busca parcial)', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.user.suspend', resource: 'x', ip: '1.1.1.1', userAgent: 't', result: 'success' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.announcement.create', resource: 'y', ip: '1.1.1.1', userAgent: 't', result: 'success' });

    const { items, total } = await listarAuditoria(testDb, { action: 'user', limit: 10, offset: 0 });
    expect(total).toBe(1);
    expect(items[0].action).toBe('admin.user.suspend');
  });

  it('filtra por actorUserId', async () => {
    const { user: admin1 } = await createUser({ role: 'admin' });
    const { user: admin2 } = await createUser({ role: 'admin' });
    await adminAudit(testDb, { actorUserId: admin1.id, action: 'a', resource: 'x', ip: '1.1.1.1', userAgent: 't', result: 'success' });
    await adminAudit(testDb, { actorUserId: admin2.id, action: 'b', resource: 'y', ip: '1.1.1.1', userAgent: 't', result: 'success' });

    const { total } = await listarAuditoria(testDb, { actorUserId: admin1.id, limit: 10, offset: 0 });
    expect(total).toBe(1);
  });

  it('pagina com limit/offset', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    for (let i = 0; i < 5; i++) {
      await adminAudit(testDb, { actorUserId: admin.id, action: `acao-${i}`, resource: 'x', ip: '1.1.1.1', userAgent: 't', result: 'success' });
    }
    const pagina1 = await listarAuditoria(testDb, { limit: 2, offset: 0 });
    const pagina2 = await listarAuditoria(testDb, { limit: 2, offset: 2 });
    expect(pagina1.items.length).toBe(2);
    expect(pagina2.items.length).toBe(2);
    expect(pagina1.items[0].id).not.toBe(pagina2.items[0].id);
  });
});
```

- [ ] **Step 4: Rodar e confirmar que falha**

Run: `npx vitest run src/services/admin/audit.test.ts`
Expected: FAIL — `Cannot find module './audit'`

- [ ] **Step 5: Implementar o serviço**

```ts
// src/services/admin/audit.ts
import { and, desc, eq, ilike, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';
// substituir `adminAuditLog` pelo nome real da tabela encontrado no Step 1
import { adminAuditLog } from '@/db/schema';

export interface ListarAuditoriaArgs {
  actorUserId?: string;
  action?: string;
  limit: number;
  offset: number;
}

export interface AuditLogItem {
  id: string;
  actorUserId: string;
  actorEmail: string | null;
  action: string;
  resource: string;
  ip: string;
  userAgent: string;
  result: string;
  createdAt: Date;
}

/** Lista o log de ações administrativas, mais recente primeiro, com filtros opcionais. */
export async function listarAuditoria(db: DB, args: ListarAuditoriaArgs): Promise<{ items: AuditLogItem[]; total: number }> {
  const conds = [];
  if (args.actorUserId) conds.push(eq(adminAuditLog.actorUserId, args.actorUserId));
  if (args.action) conds.push(ilike(adminAuditLog.action, `%${args.action}%`));
  const where = conds.length ? and(...conds) : undefined;

  const items = await db.select({
    id: adminAuditLog.id,
    actorUserId: adminAuditLog.actorUserId,
    actorEmail: users.email,
    action: adminAuditLog.action,
    resource: adminAuditLog.resource,
    ip: adminAuditLog.ip,
    userAgent: adminAuditLog.userAgent,
    result: adminAuditLog.result,
    createdAt: adminAuditLog.createdAt,
  })
    .from(adminAuditLog)
    .leftJoin(users, eq(users.id, adminAuditLog.actorUserId))
    .where(where)
    .orderBy(desc(adminAuditLog.createdAt))
    .limit(args.limit).offset(args.offset);

  const [{ total }] = await db.select({ total: count() }).from(adminAuditLog).where(where);
  return { items, total: Number(total) };
}
```

Ajustar os nomes de coluna (`actorUserId`/`ip`/`userAgent`/`result`/`createdAt`) pros nomes reais do schema Drizzle encontrados no Step 1 — os nomes acima são os mais prováveis dado o formato já usado em toda chamada existente de `adminAudit(db, {actorUserId, action, resource, ip, userAgent, result})`, mas CONFIRMAR contra o arquivo de schema antes de compilar.

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run src/services/admin/audit.test.ts`
Expected: PASS (4/4)

- [ ] **Step 7: Server function + rota**

```ts
// src/lib/api/admin-audit.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const listarAuditoriaFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    actorUserId: z.string().uuid().optional(),
    action: z.string().max(120).optional(),
    limit: z.number().int().min(1).max(100).default(30),
    offset: z.number().int().min(0).default(0),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarAuditoria } = await import('@/services/admin/audit');
    return listarAuditoria(getDb(), data);
  });
```

```tsx
// src/routes/admin.auditoria.tsx
import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';
import { listarAuditoriaFn } from '@/lib/api/admin-audit.functions';

export const Route = createFileRoute('/admin/auditoria')({
  head: () => ({ meta: [{ title: 'Admin — Auditoria' }] }),
  component: AdminAuditoria,
});

type Item = Awaited<ReturnType<typeof listarAuditoriaFn>>['items'][number];

const fmtDate = (d: string | Date) => new Date(d).toLocaleString('pt-BR');

const columns: DataTableColumn<Item>[] = [
  { id: 'data', header: 'Data', cell: (r) => fmtDate(r.createdAt), sortValue: (r) => new Date(r.createdAt) },
  { id: 'ator', header: 'Admin', cell: (r) => r.actorEmail ?? r.actorUserId },
  { id: 'acao', header: 'Ação', cell: (r) => r.action, mobileLabel: 'Ação' },
  { id: 'recurso', header: 'Recurso', cell: (r) => r.resource, hideOnMobile: true },
  { id: 'ip', header: 'IP', cell: (r) => r.ip, hideOnMobile: true },
  { id: 'resultado', header: 'Resultado', cell: (r) => r.result },
];

function AdminAuditoria() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(0);
  const limit = 30;

  const { data, isLoading } = useQuery({
    queryKey: ['admin-auditoria', action, page],
    queryFn: () => listarAuditoriaFn({ data: { action: action || undefined, limit, offset: page * limit } }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auditoria"
        subtitle="Histórico de todas as ações administrativas — quem fez o quê, quando e de onde."
      >
        <input
          value={action}
          onChange={(e) => { setAction(e.target.value); setPage(0); }}
          placeholder="Filtrar por ação (ex.: user.suspend)"
          className="w-full max-w-sm rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
      </PageHeader>

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        keyExtractor={(r) => r.id}
        isLoading={isLoading}
        pageSize={0}
        emptyState={<EmptyState variant="search" title="Nenhuma ação encontrada" description="Ajuste o filtro ou aguarde novas ações administrativas." />}
      />

      {data && data.total > limit && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{data.total} ações no total</span>
          <div className="flex gap-2">
            <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Anterior</button>
            <button disabled={(page + 1) * limit >= data.total} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Próxima</button>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 8: Regenerar `routeTree.gen.ts`, typecheck, testar rota**

Run: `npx vite dev` (alguns segundos, depois encerrar) pra regenerar `src/routeTree.gen.ts` incluindo `/admin/auditoria`; `npx tsc --noEmit 2>&1 | grep -c "error TS"` deve continuar 24.

- [ ] **Step 9: Aplicar migração 0095 em produção**

Seguir o padrão já usado no projeto pra migrações manuais pós-deploy: script Node temporário na raiz do repo usando o pacote `postgres` (`ssl: 'require'`), rodar `migrations/0095_audit_log_index.sql` contra o RDS prod, deletar o script depois.

- [ ] **Step 10: Commit**

```bash
git add migrations/0095_audit_log_index.sql migrations/meta/_journal.json src/services/admin/audit.ts src/services/admin/audit.test.ts src/lib/api/admin-audit.functions.ts src/routes/admin.auditoria.tsx src/routeTree.gen.ts
git commit -m "feat(admin): nova função de Auditoria — viewer do log de ações administrativas"
```

---

### Task 4: Nova função administrativa — Relatórios & Exportação CSV

**Files:**
- Create: `src/services/admin/relatorios.ts`
- Test: `src/services/admin/relatorios.test.ts`
- Create: `src/lib/api/admin-relatorios.functions.ts`
- Create: `src/routes/admin.relatorios.tsx`

**Interfaces:**
- Consumes: `obterMetricasAdmin`, `obterSerieTemporalAdmin`, `obterReceitaPorCarteira` (Task 2), `listarTransacoesAdmin` já existente em `src/services/admin/transacoes.ts` (ler a assinatura exata antes de reusar).
- Produces: `gerarCsvTransacoes(db, {de, ate}): Promise<string>` — retorna o conteúdo CSV pronto (não grava arquivo — a rota client-side dispara o download via `Blob`).

- [ ] **Step 1: Escrever o teste do gerador de CSV**

```ts
// src/services/admin/relatorios.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { gerarCsvTransacoes } from './relatorios';
import { transacoes } from '@/db/schema';

describe('gerarCsvTransacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera CSV com cabeçalho e uma linha por transação completed no período', async () => {
    const { user } = await createUser({});
    await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_in', estado: 'completed', provider: 'onlyup',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 200, liquidoCents: 9300,
      idempotencyKey: 'csv-test-1',
    });

    const csv = await gerarCsvTransacoes(testDb, {});
    const linhas = csv.trim().split('\n');
    expect(linhas[0]).toBe('data,usuario_email,direcao,carteira,valor_base_cents,taxa_cents,custo_gateway_cents,liquido_cents,estado');
    expect(linhas.length).toBe(2);
    expect(linhas[1]).toContain('cash_in');
    expect(linhas[1]).toContain('onlyup');
  });

  it('CSV vazio (só cabeçalho) quando não há transações no período', async () => {
    const csv = await gerarCsvTransacoes(testDb, {});
    expect(csv.trim().split('\n').length).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/services/admin/relatorios.test.ts`
Expected: FAIL — `Cannot find module './relatorios'`

- [ ] **Step 3: Implementar**

```ts
// src/services/admin/relatorios.ts
import { and, eq, gte, lt, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, users } from '@/db/schema';

export interface FiltroRelatorio {
  de?: string;
  ate?: string;
}

function csvEscape(v: string): string {
  if (v.includes(',') || v.includes('"') || v.includes('\n')) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

/** Gera CSV de todas as transações concluídas no período (ou todas, se sem filtro), pra exportação manual do admin. */
export async function gerarCsvTransacoes(db: DB, filtro: FiltroRelatorio): Promise<string> {
  const conds = [eq(transacoes.estado, 'completed')];
  if (filtro.de) conds.push(gte(transacoes.createdAt, new Date(filtro.de)));
  if (filtro.ate) conds.push(lt(transacoes.createdAt, new Date(filtro.ate)));

  const rows = await db.select({
    createdAt: transacoes.createdAt,
    email: users.email,
    direcao: transacoes.direcao,
    provider: transacoes.provider,
    valorBaseCents: transacoes.valorBaseCents,
    taxaCents: transacoes.taxaCents,
    custoGatewayCents: transacoes.custoGatewayCents,
    liquidoCents: transacoes.liquidoCents,
    estado: transacoes.estado,
  })
    .from(transacoes)
    .leftJoin(users, eq(users.id, transacoes.userId))
    .where(and(...conds))
    .orderBy(desc(transacoes.createdAt));

  const header = 'data,usuario_email,direcao,carteira,valor_base_cents,taxa_cents,custo_gateway_cents,liquido_cents,estado';
  const linhas = rows.map((r) => [
    r.createdAt.toISOString(), csvEscape(r.email ?? ''), r.direcao, r.provider,
    String(r.valorBaseCents), String(r.taxaCents), String(r.custoGatewayCents), String(r.liquidoCents), r.estado,
  ].join(','));

  return [header, ...linhas].join('\n');
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/services/admin/relatorios.test.ts`
Expected: PASS (2/2)

- [ ] **Step 5: Server function + rota com gráficos e exportação**

```ts
// src/lib/api/admin-relatorios.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const exportarCsvTransacoesFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ de: z.string().optional(), ate: z.string().optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { gerarCsvTransacoes } = await import('@/services/admin/relatorios');
    const { adminAudit } = await import('@/services/admin/access');
    const csv = await gerarCsvTransacoes(getDb(), data);
    await adminAudit(getDb(), { actorUserId: context.adminUserId, action: 'admin.relatorio.export_csv', resource: `${data.de ?? ''}:${data.ate ?? ''}`, ip: context.ip, userAgent: context.userAgent, result: 'success' });
    return { csv };
  });
```

```tsx
// src/routes/admin.relatorios.tsx
import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { TrendChart, formatTrendValue, formatTrendDate } from '@/components/ui-pro/TrendChart';
import { getAdminSeriesFn, getAdminReceitaPorCarteiraFn } from '@/lib/api/admin-metrics-series.functions';
import { exportarCsvTransacoesFn } from '@/lib/api/admin-relatorios.functions';

export const Route = createFileRoute('/admin/relatorios')({
  head: () => ({ meta: [{ title: 'Admin — Relatórios' }] }),
  component: AdminRelatorios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);
const CORES = ['#ff6a00', '#0ea5e9', '#10b981', '#a855f7', '#f59e0b'];

function AdminRelatorios() {
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [exportando, setExportando] = useState(false);

  const { data: serie } = useQuery({ queryKey: ['admin-serie', '30d'], queryFn: () => getAdminSeriesFn({ data: { periodo: '30d' } }) });
  const { data: receita } = useQuery({ queryKey: ['admin-receita-carteira', '30d'], queryFn: () => getAdminReceitaPorCarteiraFn({ data: { periodo: '30d' } }) });

  const trendData = (serie ?? []).map((p) => ({ date: p.data, value: p.entradasCents / 100 }));
  const receitaChart = (receita ?? []).map((r) => ({ nome: r.wallet, valor: r.receitaCents }));

  async function baixarCsv() {
    setExportando(true);
    try {
      const { csv } = await exportarCsvTransacoesFn({ data: { de: de || undefined, ate: ate || undefined } });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transacoes-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        subtitle="Visão consolidada de entradas, receita por carteira e exportação de dados."
        actions={
          <button
            onClick={baixarCsv}
            disabled={exportando}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {exportando ? 'Gerando…' : 'Exportar CSV'}
          </button>
        }
      >
        <div className="flex flex-wrap gap-2">
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        </div>
      </PageHeader>

      <div className="rounded-3xl border border-border bg-card p-5">
        <p className="mb-3 text-sm font-semibold text-foreground">Entradas — últimos 30 dias</p>
        <TrendChart data={trendData} valueFormatter={(v) => brl(v * 100)} dateFormatter={formatTrendDate} label="Entradas" height={260} />
      </div>

      <div className="rounded-3xl border border-border bg-card p-5">
        <p className="mb-3 text-sm font-semibold text-foreground">Receita de taxas por carteira</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={receitaChart}>
              <XAxis dataKey="nome" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={(v) => brl(Number(v))} width={80} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => brl(Number(v))} />
              <Bar dataKey="valor" radius={[6, 6, 0, 0]}>
                {receitaChart.map((c, i) => <Cell key={c.nome} fill={CORES[i % CORES.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Regenerar routeTree, typecheck, commit**

Run: `npx vite dev` (regenerar `routeTree.gen.ts`), `npx tsc --noEmit 2>&1 | grep -c "error TS"` (24).

```bash
git add src/services/admin/relatorios.ts src/services/admin/relatorios.test.ts src/lib/api/admin-relatorios.functions.ts src/routes/admin.relatorios.tsx src/routeTree.gen.ts
git commit -m "feat(admin): nova função de Relatórios — séries, receita por carteira e exportação CSV"
```

---

## Fase 1 — Redesign das páginas existentes

> Todas as tasks desta fase seguem a MESMA receita, aplicada com o conteúdo real de cada arquivo (nenhuma reescrita "genérica" — o JSX abaixo já reflete a lógica/queries/mutations exatas hoje existentes em cada arquivo, só trocando marcação por marcação):
> 1. `<h1>...</h1>` manual → `<PageHeader title=... subtitle=... actions=...>`.
> 2. Grid de métricas manuais (`<div className="rounded-2xl border border-border...">`) → `<StatCard label=... value=... icon=... delta=... />`.
> 3. `<table>` manual → `<DataTable columns=... data=... keyExtractor=... />`.
> 4. Mensagem de "nenhum item" manual → `<EmptyState variant=... title=... description=... />`.
> 5. Gráfico recharts cru (quando é uma série temporal simples) → `<TrendChart data=... />`; gráficos de comparação categórica (barras por categoria) permanecem `recharts` puro (já é o padrão certo pra esse caso, usado em `admin.index.tsx`).

### Task 5: Redesign — `admin.index.tsx` (Visão geral)

**Files:**
- Modify: `src/routes/admin.index.tsx` (82 linhas — reescrita completa)

**Interfaces:**
- Consumes: `getAdminMetricsFn`, `getAdminBalanceFn` (já existentes, sem mudança), `getAdminSeriesFn` (Task 2).
- Produces: nenhuma interface nova exposta a outras tasks.

- [ ] **Step 1: Substituir o corpo do componente**

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, Percent, Users, Clock, TrendingUp, Receipt, PiggyBank } from 'lucide-react';
import { getAdminMetricsFn, getAdminBalanceFn } from '@/lib/api/admin.functions';
import { getAdminSeriesFn } from '@/lib/api/admin-metrics-series.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { StatCard } from '@/components/ui-pro/StatCard';
import { TrendChart, formatTrendDate } from '@/components/ui-pro/TrendChart';

export const Route = createFileRoute('/admin/')({
  head: () => ({ meta: [{ title: 'Admin — Visão geral' }] }),
  component: AdminOverview,
});

type Periodo = 'hoje' | '7d' | '30d' | 'total';
const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const delta = (pct: number | null) => pct === null ? undefined : { value: `${Math.abs(pct).toFixed(1)}%`, direction: (pct >= 0 ? 'up' : 'down') as 'up' | 'down' };

function AdminOverview() {
  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const { data: m } = useQuery({ queryKey: ['admin-metrics', periodo], queryFn: () => getAdminMetricsFn({ data: { periodo } }) });
  const { data: bal } = useQuery({ queryKey: ['admin-balance'], queryFn: () => getAdminBalanceFn() });
  const { data: serie } = useQuery({ queryKey: ['admin-serie', periodo], queryFn: () => getAdminSeriesFn({ data: { periodo } }) });

  const trendData = (serie ?? []).map((p) => ({ date: p.data, value: p.entradasCents / 100 }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visão geral"
        subtitle="Métricas consolidadas da plataforma."
        actions={
          <div className="flex gap-1 rounded-xl border border-border p-1">
            {(['hoje', '7d', '30d', 'total'] as Periodo[]).map((p) => (
              <button key={p} onClick={() => setPeriodo(p)}
                className={periodo === p ? 'rounded-lg bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground' : 'rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted'}>
                {p === 'hoje' ? 'Hoje' : p === 'total' ? 'Total' : p}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Saldo GGPix" value={brl(bal?.availableCents ?? 0)} icon={Wallet} />
        <StatCard label="Entradas" value={brl(m?.entradasCents ?? 0)} delta={delta(m?.variacao.entradasPct ?? null)} icon={ArrowDownToLine} />
        <StatCard label="Saques" value={brl(m?.saquesCents ?? 0)} delta={delta(m?.variacao.saquesPct ?? null)} icon={ArrowUpFromLine} />
        <StatCard label="Receita de taxas" value={brl(m?.receitaTaxasCents ?? 0)} delta={delta(m?.variacao.receitaTaxasPct ?? null)} icon={Percent} />
        <StatCard label="Custo BSPay" value={brl(m?.custoGatewayCents ?? 0)} icon={Receipt} />
        <StatCard label="Margem real" value={brl(m?.margemRealCents ?? 0)} icon={PiggyBank} />
        <StatCard label="Ticket médio" value={brl(m?.ticketMedioCents ?? 0)} icon={TrendingUp} />
        <StatCard label="Retenção média" value={`${(m?.retencaoMediaDias ?? 0).toFixed(1)} dias`} icon={Clock} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-3xl border border-border bg-card p-5">
          <p className="mb-3 text-sm font-semibold text-foreground">Entradas — {periodo === 'total' ? 'histórico' : periodo}</p>
          <TrendChart data={trendData} valueFormatter={(v) => brl(v * 100)} dateFormatter={formatTrendDate} label="Entradas" height={260} />
        </div>
        <div className="rounded-3xl border border-border bg-card p-5">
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

- [ ] **Step 2: Validar manualmente**

Run: `npx vite dev`, abrir `/admin` logado como admin. Confirmar: mesmos números de antes (nenhuma métrica mudou de fonte), gráfico de linha novo abaixo do seletor de período, sem regressão nos filtros hoje/7d/30d/total.

- [ ] **Step 3: `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.index.tsx
git commit -m "redesign(admin): Visão geral com StatCard/PageHeader/TrendChart"
```

---

### Task 6: Redesign — Usuários (`admin.usuarios.index.tsx` + `admin.usuarios.$userId.tsx`)

**Files:**
- Modify: `src/routes/admin.usuarios.index.tsx` (95 linhas)
- Modify: `src/routes/admin.usuarios.$userId.tsx` (324 linhas — só a casca visual; `SaldoPorCarteiraCard` e os botões de ação internos NÃO mudam de lógica, só o wrapper e os cards ao redor)

**Interfaces:**
- Consumes: `listarUsuariosFn`, `criarUsuarioAprovadoFn` (sem mudança de assinatura).

- [ ] **Step 1: Reescrever `admin.usuarios.index.tsx`**

```tsx
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search, UserPlus } from 'lucide-react';
import { listarUsuariosFn, criarUsuarioAprovadoFn } from '@/lib/api/admin-usuarios.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';

export const Route = createFileRoute('/admin/usuarios/')({
  head: () => ({ meta: [{ title: 'Admin — Usuários' }] }),
  component: Usuarios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

type Item = Awaited<ReturnType<typeof listarUsuariosFn>>['items'][number];

function CriarUsuarioForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');

  const criar = useMutation({
    mutationFn: () => criarUsuarioAprovadoFn({ data: { email, cpf, username, fullName: fullName || undefined, password } }),
    onSuccess: (u) => { toast.success(`Conta criada: ${u.username}`); onCreated(); onClose(); },
    onError: (err) => toast.error((err as { message?: string })?.message ?? 'Não foi possível criar a conta.'),
  });

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-1 text-sm font-semibold text-foreground">Criar conta pré-aprovada</p>
      <p className="mb-3 text-xs text-muted-foreground">Pula verificação de documento/email/telefone — a conta já entra com KYC aprovado. Use só para onboarding manual (cliente atendido offline).</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="CPF/CNPJ" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Nome de usuário" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nome completo (opcional)" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="text" placeholder="Senha inicial (mín. 8)" className="rounded-lg border border-border bg-background px-3 py-2 text-sm sm:col-span-2" />
      </div>
      <div className="mt-3 flex gap-2">
        <button disabled={criar.isPending || !email || !cpf || !username || password.length < 8} onClick={() => criar.mutate()}
          className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {criar.isPending ? 'Criando…' : 'Criar conta'}
        </button>
        <button onClick={onClose} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
      </div>
    </div>
  );
}

function Usuarios() {
  const [q, setQ] = useState('');
  const [criando, setCriando] = useState(false);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-usuarios', q], queryFn: () => listarUsuariosFn({ data: { q: q || undefined, limit: 30, offset: 0 } }) });

  const columns: DataTableColumn<Item>[] = [
    {
      id: 'usuario', header: 'Usuário',
      cell: (u) => <div><p className="font-medium text-foreground">{u.fullName ?? u.username ?? u.email}</p><p className="text-xs text-muted-foreground">{u.email}</p></div>,
    },
    { id: 'status', header: 'Status', cell: (u) => <span className={u.status === 'active' ? 'text-success' : 'text-destructive'}>{u.status}</span> },
    { id: 'kyc', header: 'KYC', cell: (u) => u.kycStatus, hideOnMobile: true },
    { id: 'saldo', header: 'Saldo', cell: (u) => brl(u.saldoDisponivelCents), monetary: true, sortValue: (u) => u.saldoDisponivelCents },
    { id: 'acao', header: '', cell: (u) => <Link to="/admin/usuarios/$userId" params={{ userId: u.id }} className="text-lp-orange hover:underline">Abrir</Link>, align: 'right' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Usuários"
        subtitle={data ? `${data.total} usuário(s)` : undefined}
        actions={!criando && (
          <button onClick={() => setCriando(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium">
            <UserPlus className="h-4 w-4" /> Criar conta
          </button>
        )}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, email, usuário ou CPF..." className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" />
        </div>
      </PageHeader>

      {criando && <CriarUsuarioForm onClose={() => setCriando(false)} onCreated={() => qc.invalidateQueries({ queryKey: ['admin-usuarios'] })} />}

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        keyExtractor={(u) => u.id}
        isLoading={isLoading}
        pageSize={0}
        emptyState={<EmptyState variant="search" title="Nenhum usuário encontrado" description="Ajuste a busca acima." />}
      />
    </div>
  );
}
```

- [ ] **Step 2: Redesenhar a casca de `admin.usuarios.$userId.tsx`**

Ler o arquivo completo primeiro (324 linhas) pra identificar os blocos de `<div className="rounded-2xl border border-border bg-card p-...">` que envolvem cada seção (dados cadastrais, KYC, `SaldoPorCarteiraCard`, dossiê, ações de suspender/reativar). Trocar:
- O `<h1>` do topo por `<PageHeader title={...} subtitle={...} actions={<botão de voltar/suspender>} />`.
- Cada seção de card continua com a MESMA lógica interna — só padronizar `rounded-2xl` → `rounded-3xl` (consistência com o resto do design system) e confirmar que usa só tokens semânticos (já usa, não precisa trocar cor).
- Qualquer lista tabular dentro da página (ex.: histórico de logins, se houver) que hoje é `<table>` manual vira `<DataTable>` com o mesmo padrão da Task acima.

Esta etapa é edição pontual de classes/wrapper, não reescrita — o arquivo já segue os tokens certos (confirmado por leitura prévia), o ganho aqui é o `PageHeader` no topo e a padronização `rounded-3xl`.

- [ ] **Step 3: Validar manualmente + `tsc` + commit**

Run: `npx vite dev`, abrir `/admin/usuarios` e um `/admin/usuarios/:id` real, conferir que criar conta / suspender / creditar-debitar saldo continuam funcionando.

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.usuarios.index.tsx src/routes/admin.usuarios.\$userId.tsx
git commit -m "redesign(admin): página de Usuários com DataTable/PageHeader"
```

---

### Task 7: Redesign — `admin.transacoes.tsx`

**Files:**
- Modify: `src/routes/admin.transacoes.tsx` (208 linhas)

**Interfaces:**
- Consumes: `listarTransacoesAdminFn`, `obterTransacaoAdminFn`, `consultarPagadorFn`, `adminRetryEnvioFn` (sem mudança).

- [ ] **Step 1: Substituir o corpo do componente `Transacoes`, mantendo `Filtros` e `DetalheModal` com a MESMA lógica interna (só troca de wrapper de card por `rounded-3xl` nada mais nesses dois)**

```tsx
// dentro de Transacoes(), a tabela manual (linhas atuais do `<table>` até o fechamento de `</table>`) vira:
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';

type TxItem = NonNullable<Awaited<ReturnType<typeof listarTransacoesAdminFn>>>['items'][number];

// (dentro do componente, após os hooks existentes de useState/useQuery/useMutation, sem alterar nenhum deles)
const columns: DataTableColumn<TxItem>[] = [
  {
    id: 'usuario', header: 'Usuário',
    cell: (tx) => <div><p className="font-medium text-foreground">{tx.usuarioNome ?? tx.usuarioEmail}</p><p className="text-xs text-muted-foreground">{tx.usuarioEmail}</p></div>,
  },
  { id: 'direcao', header: 'Direção', cell: (tx) => tx.direcao === 'cash_in' ? 'Recebimento' : 'Envio', hideOnMobile: true },
  { id: 'valor', header: 'Valor', cell: (tx) => brl(tx.valorBaseCents), monetary: true, sortValue: (tx) => tx.valorBaseCents },
  { id: 'status', header: 'Status', cell: (tx) => <span className={ESTADO_COLOR[tx.estado] ?? ''}>{ESTADO_LABEL[tx.estado] ?? tx.estado}</span> },
  { id: 'carteira', header: 'Carteira', cell: (tx) => tx.provider, hideOnMobile: true },
  { id: 'data', header: 'Data', cell: (tx) => fmtDate(tx.createdAt), sortValue: (tx) => new Date(tx.createdAt), hideOnMobile: true },
  {
    id: 'acao', header: '', align: 'right',
    cell: (tx) => tx.direcao === 'cash_out' && (tx.estado === 'failed' || tx.estado === 'rejected') && tx.pixKey ? (
      <button
        onClick={(e) => { e.stopPropagation(); if (!retry.isPending) retry.mutate(tx.id); }}
        disabled={retry.isPending}
        title={`Reenviar ${brl(tx.valorBaseCents)} para ${tx.contraparte ?? 'destinatário'} (mesma chave PIX)`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-lp-orange hover:text-lp-orange disabled:opacity-50"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        {retry.isPending && retry.variables === tx.id ? 'Reenviando…' : 'Tentar novamente'}
      </button>
    ) : null,
  },
];

return (
  <div className="space-y-4">
    <PageHeader title="Transações" subtitle="Todas as transações do sistema, de todos os usuários." />
    <Filtros f={f} setF={(nf) => { setF(nf); setPage(0); }} />
    <DataTable
      data={data?.items ?? []}
      columns={columns}
      keyExtractor={(tx) => tx.id}
      isLoading={isLoading}
      pageSize={0}
      onRowClick={(tx) => setSelected(tx.id)}
      emptyState={<EmptyState variant="search" title="Nenhuma transação encontrada" description="Ajuste os filtros acima." />}
    />
    {data && data.total > limit && (
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{data.total} transações no total</span>
        <div className="flex gap-2">
          <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Anterior</button>
          <button disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Próxima</button>
        </div>
      </div>
    )}
    {selected && <DetalheModal id={selected} onClose={() => setSelected(null)} />}
  </div>
);
```

Nenhum `useState`/`useQuery`/`useMutation` do arquivo original muda — só o JSX de retorno do componente `Transacoes` (a tabela manual some, `Filtros` e `DetalheModal` continuam exatamente como estão hoje).

- [ ] **Step 2: Validar manualmente + `tsc` + commit**

Testar: filtros, clique numa linha abre `DetalheModal`, botão "Tentar novamente" em transação falha ainda funciona, paginação ainda funciona.

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.transacoes.tsx
git commit -m "redesign(admin): página de Transações com DataTable/PageHeader"
```

---

### Task 8: Redesign — `admin.tesouraria.tsx`

**Files:**
- Modify: `src/routes/admin.tesouraria.tsx` (213 linhas)

**Interfaces:**
- Consumes: `getTreasuryConfigFn`, `getTreasuryWalletsFn`, `quoteTreasuryFn`, `criarTreasuryWithdrawFn`, `refreshTreasuryWithdrawFn`, `listTreasuryWithdrawalsFn` (sem mudança).

- [ ] **Step 1: Ler o arquivo completo, localizar o grid de saldos por carteira (USDT) e o formulário de saque, e a lista de saques recentes**

- [ ] **Step 2: Aplicar a receita**

- Trocar o `<h1>` do topo por `<PageHeader title="Tesouraria" subtitle="Saldo em USDT e histórico de saques." />`.
- O grid de saldos por carteira (hoje provavelmente `<div className="rounded-2xl border...">` repetido por carteira) vira um `<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">` de `<StatCard label={carteira} value={fmtBRL(saldo)} icon={Coins} />` — um `StatCard` por entrada de `getTreasuryWalletsFn`.
- A lista de saques (`listTreasuryWithdrawalsFn`) vira `<DataTable>` com colunas `{data, valor, status, ação (refresh)}`, reaproveitando `STATUS_LABEL` já definido no arquivo e o botão `refreshTreasuryWithdrawFn` como `cell` da coluna de ação.
- O formulário de criação de saque (`Campo`, `quoteTreasuryFn`, `criarTreasuryWithdrawFn`) mantém a MESMA lógica — só envolver num `<div className="rounded-3xl border border-border bg-card p-5 space-y-3">` (era `rounded-2xl`, padroniza pra `rounded-3xl`).

- [ ] **Step 3: Validar manualmente + `tsc` + commit**

Testar: cotação, criação de saque real (ou mock em dev), refresh de status, lista atualiza.

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.tesouraria.tsx
git commit -m "redesign(admin): Tesouraria com StatCard/DataTable/PageHeader"
```

---

### Task 9: Redesign — Afiliados (`admin.afiliados.index.tsx` + `admin.afiliados.contas.tsx`)

**Files:**
- Modify: `src/routes/admin.afiliados.index.tsx` (143 linhas)
- Modify: `src/routes/admin.afiliados.contas.tsx` (250 linhas)

**Interfaces:**
- Consumes: `listarSaquesAdminFn`, `aprovarSaqueAdminFn`, `pagarSaqueAdminFn`, `recusarSaqueAdminFn` (index); funções equivalentes de contas de afiliados em `contas.tsx` (ler o arquivo pra confirmar os nomes exatos antes de editar).

- [ ] **Step 1: `admin.afiliados.index.tsx` — mesma receita**

- `<h1>` → `PageHeader title="Afiliados" subtitle="Solicitações de saque de comissão."`.
- Filtro de status (`STATUS_OPTIONS`) vira `children` do `PageHeader` (mesmo padrão de select usado hoje, só reposicionado).
- Tabela de saques → `DataTable` com colunas `{afiliado, valor, status (usa STATUS_COLOR existente), data, ações (aprovar/pagar/recusar — mutations idênticas)}`.
- `EmptyState variant="inbox" title="Nenhuma solicitação" description="Não há saques de afiliados pendentes neste filtro."`.

- [ ] **Step 2: `admin.afiliados.contas.tsx` — mesma receita**

Ler o arquivo completo primeiro. Aplicar: `PageHeader` no topo, qualquer tabela manual de contas de afiliados → `DataTable`, qualquer grid de métricas (total de afiliados, comissão total paga, etc., se existir) → `StatCard`.

- [ ] **Step 3: Validar manualmente + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.afiliados.index.tsx src/routes/admin.afiliados.contas.tsx
git commit -m "redesign(admin): páginas de Afiliados com DataTable/PageHeader/EmptyState"
```

---

### Task 10: Redesign — Taxas (`admin.taxas.tsx` + `admin.taxas-cartao.tsx` + `admin.taxas-whatsapp.tsx`)

**Files:**
- Modify: `src/routes/admin.taxas.tsx` (216 linhas)
- Modify: `src/routes/admin.taxas-cartao.tsx` (102 linhas)
- Modify: `src/routes/admin.taxas-whatsapp.tsx` (108 linhas)

**Interfaces:**
- Consumes: `getTaxasFn`, `setTaxaGlobalFn`, `setWalletFeeConfigFn`, `getTempPixKeyFeeScheduleFn`, `setTempPixKeyFeeScheduleFn`, `getEfiPixKeyFeeScheduleFn`, `setEfiPixKeyFeeScheduleFn` (sem mudança).

- [ ] **Step 1: As 3 páginas são formulários de configuração, sem tabela — a receita aqui é mais simples: só `PageHeader` no topo + padronizar cada bloco de formulário existente (`Campo` já é um componente reusado dentro do arquivo) pra `rounded-3xl border border-border bg-card p-5 space-y-4` (hoje alguns blocos usam `rounded-2xl`/sem padding padrão — conferir cada `<div>` de seção e alinhar).**

Em `admin.taxas.tsx`: `<h1>Taxas</h1>` → `<PageHeader title="Taxas" subtitle="Configuração global de taxas de entrada/saída por carteira." />`. Manter `useFeeFields`, `Campo` e todas as mutations idênticas.

Em `admin.taxas-cartao.tsx` e `admin.taxas-whatsapp.tsx`: mesma troca de `<h1>` por `PageHeader`.

- [ ] **Step 2: Validar manualmente (salvar taxa global, salvar taxa de cartão, salvar taxa de WhatsApp) + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.taxas.tsx src/routes/admin.taxas-cartao.tsx src/routes/admin.taxas-whatsapp.tsx
git commit -m "redesign(admin): páginas de Taxas com PageHeader e cards padronizados"
```

---

### Task 11: Redesign — `admin.configuracoes.tsx`

**Files:**
- Modify: `src/routes/admin.configuracoes.tsx` (574 linhas — a maior página do admin)

**Interfaces:**
- Consumes: todas as functions já importadas no topo do arquivo (`getPlatformSettingsFn`, `setKycEnabledFn`, `setWalletSettingsFn`, `setTempPixKeyEnabledFn`, `setEfiPixKeyEnabledFn`, `setMaintenanceModeFn`, `sendKycFeeAnnouncementFn`, `setLovableSettingsFn`, `getTempPixKeyPoolStatusFn`, `listTempPixKeysFn`, `deleteTempPixKeysFn`, `deleteAllTempPixKeysFn`, `getEfiPixKeyPoolStatusFn`) — NENHUMA muda de assinatura.

Esta página já é a mais "seções" do admin (KYC, carteiras, chave PIX temporária, Efí, modo manutenção, Lovable, avisos de KYC). Ela usa `Switch` e `Badge` de `@/components/ui` (shadcn) — MANTER esses dois (são componentes de UI base do projeto, não do design system `/app`, continuam corretos).

- [ ] **Step 1: Ler o arquivo completo (já foi lido o topo — ler o resto, 574 linhas, antes de editar) e identificar cada seção (cada bloco delimitado por um `<h2>`/título de subseção)**

- [ ] **Step 2: Aplicar**

- `<h1>Configurações</h1>` do topo → `<PageHeader title="Configurações" subtitle="Parâmetros globais da plataforma." />`.
- Cada seção (KYC, Carteiras, Chave PIX temporária, Efí, Manutenção, Lovable) continua em seu próprio card `rounded-3xl border border-border bg-card p-5` — SEM reestruturar a árvore de estado/mutations, só padronizar o wrapper visual de `rounded-2xl` (se algum ainda estiver assim) pra `rounded-3xl` e garantir espaçamento consistente (`space-y-6` entre seções no nível raiz).
- Se alguma seção tiver uma lista tabular (ex.: lista de chaves PIX temporárias de `listTempPixKeysFn`, com os badges `TEMP_PIX_KEY_STATUS_LABEL`/`TEMP_PIX_KEY_BADGE_VARIANT` já definidos), essa lista vira `DataTable` com uma coluna usando o `Badge` já importado como `cell`.

- [ ] **Step 3: Validar manualmente CADA seção (KYC toggle, wallet settings, temp pix key pool + delete, Efí pool, modo manutenção, Lovable settings, envio de aviso de taxa KYC) + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.configuracoes.tsx
git commit -m "redesign(admin): Configurações com PageHeader/DataTable, cards padronizados"
```

---

### Task 12: Redesign — `admin.envio-em-massa.tsx`

**Files:**
- Modify: `src/routes/admin.envio-em-massa.tsx` (584 linhas)

**Interfaces:**
- Consumes: todas as functions de `admin-broadcast.functions` já importadas (sem mudança). Já usa `Tabs`/`TabsContent`/`TabsList`/`TabsTrigger` de `@/components/ui/tabs` (shadcn) — MANTER, é o padrão certo pra alternar WhatsApp/Email.

- [ ] **Step 1: Ler o arquivo completo (já foi lido o topo) e localizar: (a) painel de status da sessão WhatsApp (conectar/desconectar), (b) formulário de broadcast WhatsApp, (c) formulário de broadcast Email, (d) listas de broadcasts já enviados (`listarBroadcastsWhatsappFn`/`listarBroadcastsEmailFn`)**

- [ ] **Step 2: Aplicar**

- `<h1>` → `PageHeader title="Envio em Massa" subtitle="Campanhas de WhatsApp e Email para a base de usuários." />`.
- As duas listas de histórico de broadcast (WhatsApp e Email) — hoje provavelmente tabelas/listas manuais dentro de cada `TabsContent` — viram `DataTable` cada uma, com colunas `{mensagem/assunto, destinatários, status, data}`.
- Mantém `Tabs` como estrutura de alternância entre WhatsApp/Email (não trocar por outra coisa — já é o componente certo).

- [ ] **Step 3: Validar manualmente (conectar sessão WhatsApp real ou mock, disparar broadcast de teste, ver histórico) + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.envio-em-massa.tsx
git commit -m "redesign(admin): Envio em Massa com DataTable/PageHeader"
```

---

### Task 13: Redesign — `admin.integracoes.tsx`

**Files:**
- Modify: `src/routes/admin.integracoes.tsx` (252 linhas)

**Interfaces:**
- Consumes: `getProviderCredentialsFn`, `setProviderCredentialFn`, `clearProviderCredentialFn`, `getPlatformSettingsFn`, `setAsaasSandboxEnabledFn`, `setEfiSandboxEnabledFn` (sem mudança). Já usa `Switch` de `@/components/ui/switch` — manter.

- [ ] **Step 1: Ler o arquivo completo e localizar o grid de cards por provedor (`PROVIDER_LABELS`: Asaas/GGPix/Didit/ImgBB/Efí)**

- [ ] **Step 2: Aplicar**

- `<h1>` → `PageHeader title="Integrações" subtitle="Credenciais e configuração dos provedores externos." />`.
- Cada card de provedor (hoje um bloco por `Provider` em `PROVIDER_LABELS`) passa a usar `rounded-3xl border border-border bg-card p-5` consistente (era possivelmente `rounded-2xl`), com o ícone `KeyRound` já importado no topo do card.
- Grid responsivo: `<div className="grid gap-4 sm:grid-cols-2">` envolvendo os cards de provedor.

- [ ] **Step 3: Validar manualmente (salvar/limpar credencial de um provedor, toggle sandbox) + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.integracoes.tsx
git commit -m "redesign(admin): Integrações com PageHeader e cards padronizados"
```

---

### Task 14: Redesign — Notificações (`admin.notificacoes-teste.tsx` + `admin.avisos.tsx`)

**Files:**
- Modify: `src/routes/admin.notificacoes-teste.tsx` (270 linhas)
- Modify: `src/routes/admin.avisos.tsx` (144 linhas — criado na sessão anterior, já usa `bg-[#FF6A00]`/`bg-black/40` hardcoded ao invés de tokens semânticos — esta task TAMBÉM corrige isso, trocando pros tokens do design system)

**Interfaces:**
- Consumes: `buscarUsuariosParaNotificacaoTesteFn`, `agendarNotificacaoTesteFn` (notificações-teste); `listarAnunciosFn`, `criarAnuncioFn`, `desativarAnuncioFn`, `listarUsuariosFn` (avisos) — sem mudança de assinatura.

- [ ] **Step 1: `admin.notificacoes-teste.tsx` — mesma receita**

`<h1>` → `PageHeader title="Teste de notificações" subtitle="Dispare notificações de teste (Expo/WebPush) para um usuário específico." />`. Formulário de agendamento mantém lógica idêntica, só padroniza wrapper pra `rounded-3xl`.

- [ ] **Step 2: `admin.avisos.tsx` — corrigir hardcode de cor + adotar componentes**

O arquivo hoje (criado antes deste plano) usa `bg-[#FF6A00]`/`text-black`/`border-white/10`/`bg-black/40` hardcoded em vez dos tokens semânticos usados no resto do admin (`bg-gradient-brand`, `text-primary-foreground`, `border-border`, `bg-card`). Substituir:
- `className={`rounded-xl px-4 py-2 text-sm font-medium ${scope === 'global' ? 'bg-[#FF6A00] text-black' : 'border border-white/10 text-white/70'}`}` → `className={scope === 'global' ? 'rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground' : 'rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted-foreground'}`.
- Todo `border-white/10`/`bg-white/[0.03]`/`text-white/50`/`bg-black/40` → `border-border`/`bg-background`/`text-muted-foreground`/`bg-card` respectivamente.
- `<h1 className="mb-1 text-2xl font-bold text-white">Avisos</h1>` + `<p>` de subtítulo → `<PageHeader title="Avisos" subtitle="Pop-up exibido assim que o usuário loga..." />` (mesmo texto de subtítulo já usado).
- A lista de avisos existentes (hoje `<div>` manual mapeando `anuncios`) vira `DataTable` com colunas `{escopo, mensagem, status (ativo/inativo), ação (desativar)}`.

- [ ] **Step 3: Validar manualmente (criar aviso global, criar aviso individual buscando usuário, desativar) + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.notificacoes-teste.tsx src/routes/admin.avisos.tsx
git commit -m "redesign(admin): Notificações e Avisos com tokens semânticos e DataTable"
```

---

### Task 15: Redesign — `admin.scripts.tsx`

**Files:**
- Modify: `src/routes/admin.scripts.tsx` (147 linhas)

**Interfaces:**
- Consumes: `listScriptsFn`, `createScriptFn`, `updateScriptFn`, `deleteScriptFn`, `uploadImgbbAssetFn` (sem mudança).

- [ ] **Step 1: Aplicar a receita**

- `<h1>Scripts</h1>` → `PageHeader title="Scripts" subtitle="Downloads oferecidos na página pública /scripts." actions={...}` (se houver um botão de ação de topo; senão sem `actions`).
- O formulário de criar/editar (`form` state) mantém lógica idêntica, só padroniza pra `rounded-3xl`.
- A lista de scripts (hoje `<div className="grid gap-3">` com cards manuais) vira `DataTable` com colunas `{imagem+título, descrição curta, status (ativo/inativo), ações (editar/excluir)}` — a coluna de imagem usa `cell: (s) => <img src={s.imageUrl} className="h-10 w-10 rounded-lg object-cover" />`.

- [ ] **Step 2: Validar manualmente (criar script com upload de imagem, editar, excluir) + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.scripts.tsx
git commit -m "redesign(admin): Scripts com DataTable/PageHeader"
```

---

### Task 16: Redesign — `admin.vendedores-destaque.tsx`

**Files:**
- Modify: `src/routes/admin.vendedores-destaque.tsx` (140 linhas)

**Interfaces:**
- Consumes: `listarVendedoresDestaqueAdminFn`, `criarVendedorDestaqueAdminFn`, `removerVendedorDestaqueAdminFn`, `uploadAssetFn` (sem mudança).

- [ ] **Step 1: Aplicar a receita**

- `<h1>` → `PageHeader title="Vendedores em Destaque" subtitle="Vitrine de vendedores exibida na home pública." />`.
- Formulário de criação mantém lógica idêntica, padroniza wrapper pra `rounded-3xl`.
- Lista de vendedores em destaque vira `DataTable` com colunas `{foto+nome, username, valor (brl já formatado no arquivo), ação (remover com ícone `Trash2` já importado)}`.

- [ ] **Step 2: Validar manualmente + `tsc` + commit**

```bash
npx tsc --noEmit 2>&1 | grep -c "error TS"   # 24
git add src/routes/admin.vendedores-destaque.tsx
git commit -m "redesign(admin): Vendedores em Destaque com DataTable/PageHeader"
```

---

## Fase 2 — Fechamento

### Task 17: Varredura final — screenshots mobile+desktop de todas as 17 rotas admin

**Files:**
- Nenhum arquivo de produto — só verificação. Se algo reprovar, a correção entra como fix pontual no arquivo da task correspondente (Tasks 1-16), reabrindo a task, nunca como um commit solto fora de escopo.

- [ ] **Step 1: Listar as 17 rotas a auditar**

`/admin`, `/admin/usuarios`, `/admin/usuarios/:id` (usar um id real de teste), `/admin/transacoes`, `/admin/relatorios`, `/admin/afiliados`, `/admin/afiliados/contas`, `/admin/taxas`, `/admin/taxas-cartao`, `/admin/taxas-whatsapp`, `/admin/envio-em-massa`, `/admin/tesouraria`, `/admin/configuracoes`, `/admin/integracoes`, `/admin/notificacoes-teste`, `/admin/vendedores-destaque`, `/admin/scripts`, `/admin/avisos`, `/admin/auditoria`.

- [ ] **Step 2: Para cada rota, capturar screenshot em 390px (mobile) e 1440px (desktop)**

Usar Playwright (`mcp__playwright__browser_navigate` + `browser_resize` + `browser_take_screenshot`) logado como admin — se o servidor MCP do Playwright estiver desconectado no momento da execução, usar as ferramentas `mcp__claude-in-chrome__*` (carregar via `ToolSearch` primeiro) como alternativa equivalente (`navigate` + `computer` resize + screenshot). Critério de aceite por página (nota 1-10, mesma régua do Plano 5), incluindo o checklist de `make-interfaces-feel-better`:
- Tema escuro + `.lp-cinematic` consistente com `/app/*` (nenhum branco/cinza claro vazando, fonte é Geist e não Sora/Inter — inspecionar `font-family` computado).
- Sidebar desktop presente e com item ativo destacado; bottom nav + sheet "Mais" funcionais em mobile.
- Nenhuma tabela/lista quebrando layout em 390px (checar `DataTable` cai pra modo card mobile corretamente, via prop `mobileLabel`/`hideOnMobile` já configuradas em cada task).
- Componentes do design system (`StatCard`/`PageHeader`/`EmptyState`/`DataTable`/`TrendChart`) presentes onde a task correspondente definiu.
- **Checklist `make-interfaces-feel-better`** (aplicado sobre o que já existe, sem recriar componentes): border-radius concêntrico entre cards aninhados (outer = inner + padding); números dinâmicos (saldos, contadores, percentuais) usam `tabular-nums` (já presente em `StatCard`, conferir se algum valor cru fora dele também precisa); botões usam `active:scale-[0.96]` (nunca abaixo de `0.95`); sombras em vez de bordas sólidas onde fizer sentido; nenhuma `transition: all`; toda área clicável ≥ 40×40px (checar botões de ação em linhas de `DataTable` em mobile); `AnimatePresence` com `initial={false}` onde aplicável (ex.: `AnnouncementModal`, sheets mobile do `AdminShell`).

- [ ] **Step 3: Documentar o resultado**

Anotar nota final de cada uma das 17 rotas num bloco de texto (não precisa ser um arquivo novo — cabe no relatório final desta task ao usuário). Meta: ≥8/10 em todas, igual à meta batida pelo Plano 5 em `/app/*`.

- [ ] **Step 4: Qualquer nota <8 vira fix pontual**

Reabrir a task correspondente (1-16), aplicar o fix mínimo, re-screenshot só daquela rota, atualizar a nota.

- [ ] **Step 5: Deploy final + smoke test completo**

```bash
git branch --show-current   # confirmar painel-cinematografico (ou a branch corrente)
pwd                          # confirmar raiz do repo
npx vercel deploy --prod --yes
curl -s -o /dev/null -w "%{http_code}\n" https://www.laranja.site/
curl -s -o /dev/null -w "%{http_code}\n" https://www.laranja.site/admin
```

- [ ] **Step 6: Commit final (se houver fixes da Step 4) + fechar o plano**

```bash
git add -A
git commit -m "fix(admin): ajustes finais da varredura de redesign do painel admin"
```

---

## Resumo do que este plano entrega

- **3 funções administrativas novas:** Auditoria (viewer do log de ações — ativa o item de menu que hoje existe desabilitado), Relatórios (séries temporais + receita por carteira + exportação CSV), série temporal real na Visão geral.
- **16 páginas existentes redesenhadas** com o mesmo design system já usado em `/app/*` (zero componente novo criado — só adoção do que já existe).
- **Shell admin com paridade total ao painel do usuário:** tema escuro forçado, sidebar colapsável, navegação mobile completa (bottom nav + sheet), coisa que hoje NÃO existe (admin não tem navegação nenhuma abaixo de 1024px).
- **Nenhuma mudança de comportamento** nas 16 páginas redesenhadas — toda query/mutation/validação preservada, só apresentação.
