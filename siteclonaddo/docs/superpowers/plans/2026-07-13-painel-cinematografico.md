# Painel Cinematográfico (Maquete Visual) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir uma maquete visual estática do painel do vendedor da LaranjaPay (shell + dashboard/Início) dentro do `siteclonaddo`, na rota `/painel`, com a mesma linguagem cinematográfica da landing page, sem nenhuma funcionalidade real (dados 100% mockados).

**Architecture:** Nova rota `/painel` no react-router existente. Um shell (`PainelShell`) com sidebar colapsável + topbar + nav mobile envolve a página `PainelPage`, que compõe seções visuais independentes (`SaldoCard`, `AcoesRapidas`, `StatCards`, etc.), cada uma em seu próprio arquivo. Todos os dados vêm de um único módulo `src/lib/painel-mock.ts` com formato espelhando os tipos reais do produto, pra facilitar portar depois. Reaproveita os componentes React Bits já no projeto (`ColorBends`, `GlassSurface`) e os utilitários CSS da landing (`glass-card`, `btn-brand`, `.nav-link`).

**Tech Stack:** React 19, Vite, TailwindCSS v4, react-router-dom v7, lucide-react (ícones), componentes React Bits já presentes (three.js/ColorBends), TypeScript.

## Global Constraints

- **Working dir:** `/Users/r.montoya/projetos/ultrapay/siteclonaddo`. Este projeto NÃO tem `.git` próprio — é uma subpasta do repo `ultrapay` (git root em `/Users/r.montoya/projetos/ultrapay`, branch `main`). Todos os `git add`/`commit` operam nesse repo; usar caminhos relativos ao working dir.
- **Só tema escuro.** Sem toggle claro/escuro. Fundo base `#050505`, superfícies `#0d0906`/`bg-black/40`.
- **Sem funcionalidade real.** Nenhuma chamada de rede, nenhuma mutação, nenhuma sessão. Todos os dados de `src/lib/painel-mock.ts`, valores fixos, sem aleatoriedade.
- **Sistema visual (herdado da landing):** cards `glass-card` ou `bg-black/40 backdrop-blur-xl border border-white/[0.08] rounded-2xl`; rótulos de seção `font-mono text-[11px] uppercase tracking-[0.14em] text-white/40`; números de destaque com `tabular-nums`; cor de marca `#ff6a00`/`#ff8a3d` só em ações primárias, item de nav ativo e glow do saldo — nunca em área grande de fundo.
- **Efeito WebGL com moderação:** único fundo animado permitido é um `ColorBends` de baixíssima intensidade (`opacity` baixa) atrás do card de saldo. Resto da interface estática.
- **Fonte:** `font-sans` = Geist (já configurada em `index.css`), `font-mono` = Geist Mono.
- **Verificação de cada task:** como são componentes puramente visuais sem lógica testável, o ciclo de teste é: (1) `npx tsc -b` limpo (zero erros), (2) `npm run build` conclui sem erro, (3) a rota `/painel` renderiza a seção nova. Não há testes unitários (não há comportamento a testar — só marcação/estilo).
- **Skill de polish:** antes de escrever JSX de cada componente visual, o implementador DEVE carregar a skill `make-interfaces-feel-better` e aplicar seus princípios (hierarquia, espaçamento óptico, estados de hover, tabular-nums, micro-interações). Isto é requisito de qualidade, não opcional.
- **Commits:** português, Conventional Commits, trailer `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- **Ícones:** `lucide-react` (adicionado na Task 1). Nunca inventar SVGs à mão quando um ícone lucide serve.

---

### Task 1: Dependência de ícones + dados mock + rota placeholder

**Files:**
- Modify: `package.json` (adicionar `lucide-react`)
- Create: `src/lib/painel-mock.ts`
- Create: `src/pages/PainelPage.tsx`
- Modify: `src/main.tsx` (registrar rota `/painel`)

**Interfaces:**
- Produces:
  - `formatBRL(cents_or_reais: number): string` — formata número em reais (recebe valor em reais, não centavos).
  - `painelMock` — objeto com: `user`, `saldoReais`, `saldoPorCarteira`, `variacaoDia`, `statsHoje`, `trend`, `transacoes`, `autoWithdraw`, `notificacoes`, `primeirosPassos`, `topVendedores`. Tipos exportados: `Transacao`, `TrendPoint`, `Notificacao`, `PrimeiroPasso`, `Vendedor`.

- [ ] **Step 1: Adicionar lucide-react**

Run: `npm install lucide-react@^0.400.0`
Expected: adiciona 1 package, sem erros.

- [ ] **Step 2: Criar `src/lib/painel-mock.ts`**

```typescript
export type TrendPoint = { date: string; value: number }

export type Transacao = {
  id: string
  tipo: 'cash_in' | 'cash_out'
  valor: number // reais
  contraparte: string
  descricao: string
  data: string // ISO
  status: 'concluido' | 'pendente' | 'falhou'
}

export type Notificacao = { id: string; titulo: string; mensagem: string; tempo: string; lida: boolean }
export type PrimeiroPasso = { id: string; label: string; done: boolean }
export type Vendedor = { pos: number; nome: string; valor: number }

export function formatBRL(reais: number): string {
  return reais.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })
}

const dia = (offset: number, value: number): TrendPoint => {
  // datas fixas a partir de 2026-07-13, offset negativo = dias atrás
  const base = new Date('2026-07-13T00:00:00Z')
  base.setUTCDate(base.getUTCDate() + offset)
  return { date: base.toISOString().slice(0, 10), value }
}

const d7: TrendPoint[] = [
  dia(-6, 1240), dia(-5, 2180), dia(-4, 1760), dia(-3, 3050),
  dia(-2, 2640), dia(-1, 4120), dia(0, 3890),
]

const d30: TrendPoint[] = Array.from({ length: 30 }, (_, i) => {
  const offset = i - 29
  // curva suave fixa (sem random): senoide + tendência de alta
  const base = 1500 + i * 90
  const wave = Math.round(Math.sin(i / 3) * 600)
  return dia(offset, Math.max(300, base + wave))
})

export const painelMock = {
  user: {
    nome: 'Kauan Montana',
    primeiroNome: 'Kauan',
    kycStatus: 'pending' as 'pending' | 'approved',
    iniciais: 'RP',
  },
  saldoReais: 12450.9,
  saldoPorCarteira: {
    principal: 8230.4, // PIX Principal
    plus: 4220.5, // PIX Plus
  },
  saldoPendenteCartao: 1890.0,
  variacaoDia: { valor: 3890.0, pct: 12.4, direction: 'up' as 'up' | 'down' },
  statsHoje: {
    recebidoHoje: 3890.0,
    enviadoHoje: 1240.5,
    cobrancasPendentes: 7,
    taxaMediaPct: 2.0,
  },
  trend: { d7, d30 },
  transacoes: [
    { id: 't1', tipo: 'cash_in', valor: 297.0, contraparte: 'Maria Silva', descricao: 'Pedido #1042', data: '2026-07-13T14:22:00Z', status: 'concluido' },
    { id: 't2', tipo: 'cash_in', valor: 49.9, contraparte: 'João Pedro', descricao: 'Assinatura Pro', data: '2026-07-13T12:08:00Z', status: 'concluido' },
    { id: 't3', tipo: 'cash_out', valor: 1200.0, contraparte: 'Saque — conta pessoal', descricao: 'Saque automático', data: '2026-07-13T09:30:00Z', status: 'concluido' },
    { id: 't4', tipo: 'cash_in', valor: 89.9, contraparte: 'Ana Costa', descricao: 'Rifa #12', data: '2026-07-12T21:47:00Z', status: 'concluido' },
    { id: 't5', tipo: 'cash_in', valor: 590.0, contraparte: 'Carlos Mendes', descricao: 'Pedido #1039', data: '2026-07-12T18:15:00Z', status: 'pendente' },
  ] satisfies Transacao[],
  autoWithdraw: { enabled: true, chavePix: 'kauan@email.com', thresholdReais: 500 },
  notificacoes: [
    { id: 'n1', titulo: 'Pagamento recebido', mensagem: 'R$ 297,00 de Maria Silva', tempo: 'há 2 min', lida: false },
    { id: 'n2', titulo: 'Saque concluído', mensagem: 'R$ 1.200,00 na sua conta', tempo: 'há 5 h', lida: false },
    { id: 'n3', titulo: 'Nova venda', mensagem: 'Assinatura Pro — R$ 49,90', tempo: 'ontem', lida: true },
  ] satisfies Notificacao[],
  primeirosPassos: [
    { id: 'p1', label: 'Verificar conta', done: false },
    { id: 'p2', label: 'Conectar WhatsApp', done: false },
    { id: 'p3', label: 'Criar primeiro link', done: true },
    { id: 'p4', label: 'Configurar saque automático', done: true },
  ] satisfies PrimeiroPasso[],
  topVendedores: [
    { pos: 1, nome: 'InfoMonks', valor: 89400 },
    { pos: 2, nome: 'DropZilla', valor: 62100 },
    { pos: 3, nome: 'PixelStore', valor: 47800 },
    { pos: 4, nome: 'Você', valor: 31200 },
    { pos: 5, nome: 'Assinly', valor: 28900 },
  ] satisfies Vendedor[],
}
```

- [ ] **Step 3: Criar `src/pages/PainelPage.tsx` (placeholder mínimo)**

```tsx
export default function PainelPage() {
  return (
    <div className="min-h-screen bg-[#050505] p-10 text-white">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight">Em construção</h1>
    </div>
  )
}
```

- [ ] **Step 4: Registrar rota em `src/main.tsx`**

Adicionar o import e a rota (após a rota `/entrar`):
```tsx
import PainelPage from './pages/PainelPage.tsx'
```
E dentro de `<Routes>`:
```tsx
        <Route path="/painel" element={<PainelPage />} />
```

- [ ] **Step 5: Verificar typecheck + build**

Run: `npx tsc -b`
Expected: sem saída (zero erros).

Run: `npm run build`
Expected: `✓ built in ...`, sem erro.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/painel-mock.ts src/pages/PainelPage.tsx src/main.tsx
git commit -m "feat(painel): dados mock + rota /painel + dependência lucide-react"
```

---

### Task 2: Shell do painel (sidebar + topbar + nav mobile)

**Files:**
- Create: `src/components/painel/PainelShell.tsx`
- Modify: `src/pages/PainelPage.tsx` (envolver conteúdo no shell)

**Interfaces:**
- Consumes: `painelMock` (para nome/iniciais do usuário e contador de notificações não-lidas).
- Produces: `PainelShell({ children, title })` — layout com sidebar fixa colapsável (desktop), topbar sticky com título/notificações/perfil, e barra de navegação inferior (mobile). `title: string` aparece na topbar. `children` renderiza na área de conteúdo.

**Antes de começar:** carregar a skill `make-interfaces-feel-better`.

- [ ] **Step 1: Criar `src/components/painel/PainelShell.tsx`**

```tsx
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Home, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Zap, Link2, Mail,
  MessageCircle, Package, Workflow, Receipt, BarChart3, Users, Trophy, Gift,
  Code2, BellRing, Smartphone, ShieldCheck, HelpCircle, Headset, LogOut,
  PanelLeftClose, PanelLeftOpen, Bell, MoreHorizontal,
} from 'lucide-react'
import { painelMock } from '../../lib/painel-mock'

type NavItem = { label: string; icon: typeof Home; active?: boolean }
type NavGroup = { heading?: string; items: NavItem[] }

const NAV: NavGroup[] = [
  {
    items: [
      { label: 'Início', icon: Home, active: true },
      { label: 'Receber', icon: ArrowDownLeft },
      { label: 'Enviar', icon: ArrowUpRight },
      { label: 'Transferir', icon: ArrowLeftRight },
      { label: 'Saque Automático', icon: Zap },
    ],
  },
  {
    heading: 'Vendas',
    items: [
      { label: 'Link de pagamento', icon: Link2 },
      { label: 'Cobrar por Email', icon: Mail },
      { label: 'Cobrar por WhatsApp', icon: MessageCircle },
      { label: 'Produtos', icon: Package },
      { label: 'Meus Fluxos', icon: Workflow },
      { label: 'Extrato', icon: Receipt },
      { label: 'Relatórios', icon: BarChart3 },
      { label: 'Inscritos', icon: Users },
    ],
  },
  {
    heading: 'Comunidade',
    items: [
      { label: 'Contatos', icon: Users },
      { label: 'Conquistas', icon: Trophy },
      { label: 'Afiliados', icon: Gift },
    ],
  },
  {
    heading: 'Conta',
    items: [
      { label: 'API', icon: Code2 },
      { label: 'Lembretes', icon: BellRing },
      { label: 'Meu WhatsApp', icon: Smartphone },
      { label: 'Segurança', icon: ShieldCheck },
      { label: 'Ajuda', icon: HelpCircle },
    ],
  },
]

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const Icon = item.icon
  return (
    <button
      title={collapsed ? item.label : undefined}
      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
        item.active
          ? 'bg-white/[0.05] text-white'
          : 'text-white/55 hover:bg-white/[0.03] hover:text-white'
      } ${collapsed ? 'justify-center px-0' : ''}`}
    >
      <Icon className={`h-[18px] w-[18px] shrink-0 ${item.active ? 'text-[#ff8a3d]' : 'text-white/45 group-hover:text-white/70'}`} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </button>
  )
}

export default function PainelShell({ children, title }: { children: ReactNode; title: string }) {
  const [collapsed, setCollapsed] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const unread = painelMock.notificacoes.filter((n) => !n.lida).length

  const sidebarW = collapsed ? 'lg:w-[4.75rem]' : 'lg:w-64'
  const contentPad = collapsed ? 'lg:pl-[4.75rem]' : 'lg:pl-64'

  return (
    <div className="min-h-dvh bg-[#050505] text-white">
      {/* Sidebar desktop */}
      <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/[0.06] bg-[#0a0705]/80 backdrop-blur-xl transition-[width] duration-300 lg:flex ${sidebarW}`}>
        <div className={`flex items-center py-5 ${collapsed ? 'justify-center px-2' : 'justify-between pl-5 pr-3'}`}>
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-8 w-8 rounded-lg" />
            {!collapsed && <span className="text-[15px] font-medium tracking-tight">LaranjaPay</span>}
          </Link>
          {!collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              aria-label="Recolher menu"
              className="grid h-8 w-8 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <PanelLeftClose className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            onClick={() => setCollapsed(false)}
            aria-label="Expandir menu"
            className="mx-auto mb-2 grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          </button>
        )}

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV.map((group, gi) => (
            <div key={gi} className="space-y-1">
              {group.heading && !collapsed && (
                <p className="px-3 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white/30">{group.heading}</p>
              )}
              {group.items.map((item) => (
                <NavLink key={item.label} item={item} collapsed={collapsed} />
              ))}
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-white/[0.06] p-3">
          <button
            title={collapsed ? 'Falar com gerente' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.04] hover:text-white ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <Headset className="h-[18px] w-[18px] shrink-0 text-[#ff8a3d]" />
            {!collapsed && 'Falar com gerente'}
          </button>
          <button
            title={collapsed ? 'Sair' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.04] hover:text-white ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && 'Sair'}
          </button>
        </div>
      </aside>

      {/* Topbar */}
      <header className={`sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] bg-black/40 px-4 backdrop-blur-xl transition-[padding] duration-300 ${contentPad}`}>
        <div className="flex items-center gap-2.5 lg:pl-4">
          <img src="/laranjapay-icon.png" alt="LaranjaPay" className="h-7 w-7 rounded-lg lg:hidden" />
          <h1 className="text-lg font-medium tracking-tight">{title}</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            aria-label="Notificações"
            className="relative grid h-10 w-10 place-items-center rounded-xl text-white/60 transition-colors hover:bg-white/[0.05] hover:text-white"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unread > 0 && (
              <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff6a00] px-1 text-[10px] font-bold text-white">
                {unread}
              </span>
            )}
          </button>
          <button className="flex items-center gap-2 rounded-xl border border-white/[0.08] py-1.5 pl-1.5 pr-3 transition-colors hover:border-white/[0.15]">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-[12px] font-semibold text-white">
              {painelMock.user.iniciais}
            </span>
            <span className="hidden text-[13px] font-medium text-white/80 sm:block">{painelMock.user.primeiroNome}</span>
          </button>
        </div>
      </header>

      {/* Conteúdo */}
      <main className={`px-4 pb-28 pt-6 transition-[padding] duration-300 lg:px-8 lg:pb-12 ${contentPad}`}>
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Nav mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-black/70 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[
            { label: 'Início', icon: Home },
            { label: 'Receber', icon: ArrowDownLeft },
            { label: 'Enviar', icon: ArrowUpRight, primary: true },
            { label: 'Extrato', icon: Receipt },
            { label: 'Mais', icon: MoreHorizontal, onClick: () => setMoreOpen(true) },
          ].map((it) => {
            const Icon = it.icon
            return (
              <button
                key={it.label}
                onClick={'onClick' in it ? it.onClick : undefined}
                className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-white/55"
              >
                <span className={`grid h-9 w-9 place-items-center rounded-full ${'primary' in it && it.primary ? 'btn-brand text-white' : ''}`}>
                  <Icon className="h-5 w-5" />
                </span>
                {it.label}
              </button>
            )
          })}
        </div>
      </nav>

      {/* Sheet "Mais" mobile */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-white/[0.08] bg-[#0a0705] p-4 pb-8">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Mais opções</p>
            <div className="grid gap-1">
              {NAV.flatMap((g) => g.items).slice(3).map((item) => {
                const Icon = item.icon
                return (
                  <button key={item.label} className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-white/80 hover:bg-white/[0.04]">
                    <Icon className="h-5 w-5 text-[#ff8a3d]" /> {item.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Atualizar `src/pages/PainelPage.tsx` pra usar o shell**

```tsx
import PainelShell from '../components/painel/PainelShell'

export default function PainelPage() {
  return (
    <PainelShell title="Início">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Conteúdo em construção</p>
    </PainelShell>
  )
}
```

- [ ] **Step 3: Verificar typecheck + build + render**

Run: `npx tsc -b`
Expected: sem erros.

Run: `npm run build`
Expected: `✓ built`.

Verificação visual: abrir `/painel` — sidebar com grupos de nav, item "Início" ativo em laranja, topbar com sino (badge "2") e avatar "RP", nav inferior no mobile. Colapsar/expandir a sidebar funciona.

- [ ] **Step 4: Commit**

```bash
git add src/components/painel/PainelShell.tsx src/pages/PainelPage.tsx
git commit -m "feat(painel): shell com sidebar colapsável, topbar e nav mobile"
```

---

### Task 3: Card de saldo (hero com ColorBends de fundo)

**Files:**
- Create: `src/components/painel/SaldoCard.tsx`
- Modify: `src/pages/PainelPage.tsx` (renderizar o card)

**Interfaces:**
- Consumes: `painelMock` (`saldoReais`, `saldoPorCarteira`, `saldoPendenteCartao`, `variacaoDia`), `formatBRL`; `ColorBends` de `../reactbits/ColorBends/ColorBends`.
- Produces: `SaldoCard()` — card hero do saldo, autocontido (gerencia seu próprio estado de ocultar/mostrar).

**Antes de começar:** carregar a skill `make-interfaces-feel-better`.

- [ ] **Step 1: Criar `src/components/painel/SaldoCard.tsx`**

```tsx
import { useState } from 'react'
import { Eye, EyeOff, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import ColorBends from '../reactbits/ColorBends/ColorBends'
import { painelMock, formatBRL } from '../../lib/painel-mock'

const carteiras = [
  { key: 'principal', label: 'PIX Principal' },
  { key: 'plus', label: 'PIX Plus' },
] as const

export default function SaldoCard() {
  const [hidden, setHidden] = useState(false)
  const { saldoReais, saldoPorCarteira, saldoPendenteCartao, variacaoDia } = painelMock
  const DeltaIcon = variacaoDia.direction === 'down' ? ArrowDownRight : ArrowUpRight
  const sinal = variacaoDia.direction === 'down' ? '−' : '+'
  const mask = 'R$ ••••••'

  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0b0704]/60 p-6 backdrop-blur-xl sm:p-7">
      <div className="pointer-events-none absolute inset-0 -z-10 opacity-40">
        <ColorBends
          color="#ff6a00"
          speed={0.15}
          frequency={0.8}
          noise={0.12}
          bandWidth={0.12}
          rotation={110}
          fadeTop={0.7}
          iterations={1}
          intensity={1.1}
        />
      </div>
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-[#0b0704]/40 via-transparent to-[#0b0704]/70" />

      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">Saldo disponível</p>
        <button
          onClick={() => setHidden((v) => !v)}
          aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
          className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-white/70 transition-colors hover:bg-white/[0.12] hover:text-white"
        >
          {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      <p className="mt-2.5 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
        {hidden ? mask : formatBRL(saldoReais)}
      </p>

      <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-white/80">
        <DeltaIcon className="h-4 w-4 text-[#ff8a3d]" />
        {hidden ? '••• hoje' : `${sinal} ${formatBRL(Math.abs(variacaoDia.valor))} hoje (${sinal}${variacaoDia.pct.toFixed(1)}%)`}
      </p>

      {saldoPendenteCartao > 0 && (
        <p className="mt-1 text-[13px] text-white/50">
          + {hidden ? 'R$ •••' : formatBRL(saldoPendenteCartao)} pendente (cartão em liberação)
        </p>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3">
        {carteiras.map((c) => (
          <div key={c.key} className="min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
            <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">{c.label}</p>
            <p className="mt-1 truncate text-lg font-semibold tabular-nums">
              {hidden ? 'R$ •••' : formatBRL(saldoPorCarteira[c.key])}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Renderizar em `src/pages/PainelPage.tsx`**

```tsx
import PainelShell from '../components/painel/PainelShell'
import SaldoCard from '../components/painel/SaldoCard'

export default function PainelPage() {
  return (
    <PainelShell title="Início">
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight">Olá, {'Kauan'} 👋</h2>
        </div>
        <SaldoCard />
      </div>
    </PainelShell>
  )
}
```

- [ ] **Step 3: Verificar typecheck + build + render**

Run: `npx tsc -b` → sem erros. `npm run build` → `✓ built`.
Visual: card de saldo com ColorBends fraco atrás, saldo `R$ 12.450,90`, variação `+ R$ 3.890,00 hoje (+12.4%)`, breakdown das duas carteiras. Botão olho oculta/mostra.

- [ ] **Step 4: Commit**

```bash
git add src/components/painel/SaldoCard.tsx src/pages/PainelPage.tsx
git commit -m "feat(painel): card de saldo hero com ColorBends de fundo"
```

---

### Task 4: Ações rápidas + banners de alerta + primeiros passos

**Files:**
- Create: `src/components/painel/AcoesRapidas.tsx`
- Create: `src/components/painel/BannerAlerta.tsx`
- Create: `src/components/painel/PrimeirosPassos.tsx`
- Modify: `src/pages/PainelPage.tsx`

**Interfaces:**
- Consumes: `painelMock.primeirosPassos`, lucide icons.
- Produces:
  - `AcoesRapidas()` — grid de botões de ação (Receber/Enviar/Cobrar/Link/Sacar).
  - `BannerAlerta({ icon, titulo, texto, cta })` — banner glass âmbar reutilizável. `icon: LucideIcon`, `titulo: string`, `texto: string`, `cta: string`.
  - `PrimeirosPassos()` — checklist de onboarding (esconde-se se tudo `done`).

**Antes de começar:** carregar a skill `make-interfaces-feel-better`.

- [ ] **Step 1: Criar `src/components/painel/AcoesRapidas.tsx`**

```tsx
import { ArrowDownLeft, ArrowUpRight, Receipt, Link2, ArrowDownRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type Acao = { label: string; icon: LucideIcon; tint: string; primary?: boolean }

const acoes: Acao[] = [
  { label: 'Receber', icon: ArrowDownLeft, tint: 'bg-emerald-500/15 text-emerald-400' },
  { label: 'Enviar', icon: ArrowUpRight, tint: 'btn-brand text-white', primary: true },
  { label: 'Cobrar', icon: Receipt, tint: 'bg-[#ff6a00]/15 text-[#ff8a3d]' },
  { label: 'Link', icon: Link2, tint: 'bg-[#ffb566]/15 text-[#ffb566]' },
  { label: 'Sacar agora', icon: ArrowDownRight, tint: 'bg-emerald-500/15 text-emerald-400' },
]

export default function AcoesRapidas() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {acoes.map((a) => {
        const Icon = a.icon
        return (
          <button
            key={a.label}
            className="group flex flex-col items-start justify-between gap-5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 text-left backdrop-blur-xl transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${a.tint}`}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-white">{a.label}</span>
          </button>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 2: Criar `src/components/painel/BannerAlerta.tsx`**

```tsx
import type { LucideIcon } from 'lucide-react'

export default function BannerAlerta({
  icon: Icon,
  titulo,
  texto,
  cta,
}: {
  icon: LucideIcon
  titulo: string
  texto: string
  cta: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#ffb566]/20 bg-[#ffb566]/[0.06] px-5 py-4 backdrop-blur-xl">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ffb566]/15 text-[#ffb566]">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">{titulo}</p>
        <p className="text-[13px] text-white/55">{texto}</p>
      </div>
      <button className="shrink-0 rounded-xl border border-white/[0.14] px-4 py-2 font-mono text-[12px] uppercase tracking-[0.08em] text-white/85 transition-colors hover:border-white/[0.3] hover:text-white">
        {cta}
      </button>
    </div>
  )
}
```

- [ ] **Step 3: Criar `src/components/painel/PrimeirosPassos.tsx`**

```tsx
import { Check } from 'lucide-react'
import { painelMock } from '../../lib/painel-mock'

export default function PrimeirosPassos() {
  const passos = painelMock.primeirosPassos
  const feitos = passos.filter((p) => p.done).length
  if (feitos === passos.length) return null

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Primeiros passos</p>
        <span className="font-mono text-[12px] text-white/50">{feitos}/{passos.length}</span>
      </div>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {passos.map((p) => (
          <div
            key={p.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
              p.done ? 'border-white/[0.05] bg-white/[0.02]' : 'border-[#ff6a00]/20 bg-[#ff6a00]/[0.05]'
            }`}
          >
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${p.done ? 'bg-emerald-500/20 text-emerald-400' : 'border border-white/20 text-transparent'}`}>
              <Check className="h-3.5 w-3.5" />
            </span>
            <span className={`text-sm ${p.done ? 'text-white/40 line-through' : 'font-medium text-white'}`}>{p.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Compor em `src/pages/PainelPage.tsx`**

```tsx
import { ShieldCheck, Smartphone } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import SaldoCard from '../components/painel/SaldoCard'
import AcoesRapidas from '../components/painel/AcoesRapidas'
import BannerAlerta from '../components/painel/BannerAlerta'
import PrimeirosPassos from '../components/painel/PrimeirosPassos'

export default function PainelPage() {
  return (
    <PainelShell title="Início">
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight">Olá, Kauan Montana 👋</h2>
        </div>

        <BannerAlerta
          icon={ShieldCheck}
          titulo="Verifique sua conta"
          texto="Confirme seus dados pra liberar saques sem limite."
          cta="Verificar"
        />

        <PrimeirosPassos />
        <SaldoCard />
        <AcoesRapidas />

        <BannerAlerta
          icon={Smartphone}
          titulo="Conecte seu WhatsApp"
          texto="Cobre clientes e receba confirmações direto no WhatsApp."
          cta="Conectar"
        />
      </div>
    </PainelShell>
  )
}
```

- [ ] **Step 5: Verificar typecheck + build + render**

Run: `npx tsc -b` → sem erros. `npm run build` → `✓ built`.
Visual: banners âmbar, checklist "2/4", grid de 5 ações (Enviar com glow laranja).

- [ ] **Step 6: Commit**

```bash
git add src/components/painel/AcoesRapidas.tsx src/components/painel/BannerAlerta.tsx src/components/painel/PrimeirosPassos.tsx src/pages/PainelPage.tsx
git commit -m "feat(painel): ações rápidas, banners de alerta e primeiros passos"
```

---

### Task 5: Stat cards + status de saque automático

**Files:**
- Create: `src/components/painel/StatCards.tsx`
- Create: `src/components/painel/SaqueAutomatico.tsx`
- Modify: `src/pages/PainelPage.tsx`

**Interfaces:**
- Consumes: `painelMock.statsHoje`, `painelMock.autoWithdraw`, `formatBRL`, lucide icons.
- Produces: `StatCards()` — grid de 4 indicadores; `SaqueAutomatico()` — card de status do saque automático.

**Antes de começar:** carregar a skill `make-interfaces-feel-better`.

- [ ] **Step 1: Criar `src/components/painel/StatCards.tsx`**

```tsx
import { ArrowDownLeft, ArrowUpRight, Receipt, Percent } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { painelMock, formatBRL } from '../../lib/painel-mock'

const s = painelMock.statsHoje
const cards: { label: string; value: string; sub: string; icon: LucideIcon }[] = [
  { label: 'Recebido hoje', value: formatBRL(s.recebidoHoje), sub: 'Cash-in de hoje', icon: ArrowDownLeft },
  { label: 'Enviado hoje', value: formatBRL(s.enviadoHoje), sub: 'Cash-out de hoje', icon: ArrowUpRight },
  { label: 'Cobranças pendentes', value: String(s.cobrancasPendentes), sub: 'Aguardando pagamento', icon: Receipt },
  { label: 'Taxa média', value: `${s.taxaMediaPct.toFixed(2)}%`, sub: 'Últimos 30 dias', icon: Percent },
]

export default function StatCards() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon
        return (
          <div key={c.label} className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">{c.label}</p>
              <Icon className="h-4 w-4 text-white/30" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">{c.value}</p>
            <p className="mt-0.5 text-[12px] text-white/40">{c.sub}</p>
          </div>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 2: Criar `src/components/painel/SaqueAutomatico.tsx`**

```tsx
import { Zap } from 'lucide-react'
import { painelMock, formatBRL } from '../../lib/painel-mock'

export default function SaqueAutomatico() {
  const aw = painelMock.autoWithdraw
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/[0.08] bg-black/40 px-5 py-4 backdrop-blur-xl">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
        <Zap className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-white">Saque automático</p>
          <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${aw.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/50'}`}>
            {aw.enabled ? 'Ativo' : 'Inativo'}
          </span>
        </div>
        <p className="text-[13px] text-white/55">
          {aw.enabled
            ? `Saca automaticamente ao atingir ${formatBRL(aw.thresholdReais)} · ${aw.chavePix}`
            : 'Configure pra sacar sozinho quando bater o valor.'}
        </p>
      </div>
      <button className="shrink-0 rounded-xl border border-white/[0.14] px-4 py-2 font-mono text-[12px] uppercase tracking-[0.08em] text-white/85 transition-colors hover:border-white/[0.3] hover:text-white">
        Ajustar
      </button>
    </div>
  )
}
```

- [ ] **Step 3: Compor em `PainelPage.tsx`** (adicionar imports e inserir após `AcoesRapidas`):

```tsx
import StatCards from '../components/painel/StatCards'
import SaqueAutomatico from '../components/painel/SaqueAutomatico'
```
E no JSX, logo após `<AcoesRapidas />`:
```tsx
        <StatCards />
        <SaqueAutomatico />
```

- [ ] **Step 4: Verificar typecheck + build + render**

Run: `npx tsc -b` → sem erros. `npm run build` → `✓ built`.
Visual: 4 stat cards (`R$ 3.890,00`, `R$ 1.240,50`, `7`, `2.00%`), card de saque automático "Ativo".

- [ ] **Step 5: Commit**

```bash
git add src/components/painel/StatCards.tsx src/components/painel/SaqueAutomatico.tsx src/pages/PainelPage.tsx
git commit -m "feat(painel): stat cards do dia e status de saque automático"
```

---

### Task 6: Gráfico de recebimentos (SVG próprio + toggle 7/30 dias)

**Files:**
- Create: `src/components/painel/GraficoRecebimentos.tsx`
- Modify: `src/pages/PainelPage.tsx`

**Interfaces:**
- Consumes: `painelMock.trend` (`d7`/`d30`, cada um `TrendPoint[]`), `formatBRL`.
- Produces: `GraficoRecebimentos()` — card com área-chart SVG autocontido e toggle de período. Sem dependências novas (SVG puro).

**Antes de começar:** carregar a skill `make-interfaces-feel-better`.

- [ ] **Step 1: Criar `src/components/painel/GraficoRecebimentos.tsx`**

```tsx
import { useMemo, useState } from 'react'
import { painelMock, formatBRL, type TrendPoint } from '../../lib/painel-mock'

const W = 720
const H = 240
const PAD = { top: 16, right: 8, bottom: 24, left: 8 }

function buildPaths(points: TrendPoint[]) {
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const max = Math.max(...points.map((p) => p.value), 1)
  const stepX = innerW / Math.max(points.length - 1, 1)
  const coords = points.map((p, i) => {
    const x = PAD.left + i * stepX
    const y = PAD.top + innerH - (p.value / max) * innerH
    return [x, y] as const
  })
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L ${coords[coords.length - 1][0].toFixed(1)} ${PAD.top + innerH} L ${coords[0][0].toFixed(1)} ${PAD.top + innerH} Z`
  return { line, area, max }
}

export default function GraficoRecebimentos() {
  const [range, setRange] = useState<'7' | '30'>('7')
  const points = range === '7' ? painelMock.trend.d7 : painelMock.trend.d30
  const { line, area, max } = useMemo(() => buildPaths(points), [points])
  const total = points.reduce((s, p) => s + p.value, 0)

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Recebimentos</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatBRL(total)}</p>
          <p className="text-[12px] text-white/40">no período · pico {formatBRL(max)}</p>
        </div>
        <div className="flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {(['7', '30'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 font-mono text-[12px] uppercase tracking-[0.06em] transition-colors ${
                range === r ? 'bg-white text-black' : 'text-white/50 hover:text-white'
              }`}
            >
              {r} dias
            </button>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" preserveAspectRatio="none">
        <defs>
          <linearGradient id="grad-receb" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={PAD.left}
            x2={W - PAD.right}
            y1={PAD.top + (H - PAD.top - PAD.bottom) * f}
            y2={PAD.top + (H - PAD.top - PAD.bottom) * f}
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="1"
          />
        ))}
        <path d={area} fill="url(#grad-receb)" />
        <path d={line} fill="none" stroke="#ff8a3d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}
```

- [ ] **Step 2: Compor em `PainelPage.tsx`** (import + inserir após `SaqueAutomatico`):

```tsx
import GraficoRecebimentos from '../components/painel/GraficoRecebimentos'
```
No JSX, após `<SaqueAutomatico />`:
```tsx
        <GraficoRecebimentos />
```

- [ ] **Step 3: Verificar typecheck + build + render**

Run: `npx tsc -b` → sem erros. `npm run build` → `✓ built`.
Visual: gráfico de área laranja com gradiente, gridlines sutis, toggle 7/30 dias troca a curva, total do período no topo.

- [ ] **Step 4: Commit**

```bash
git add src/components/painel/GraficoRecebimentos.tsx src/pages/PainelPage.tsx
git commit -m "feat(painel): gráfico de recebimentos (SVG próprio) com toggle 7/30 dias"
```

---

### Task 7: Atividade recente + top vendedores

**Files:**
- Create: `src/components/painel/AtividadeRecente.tsx`
- Create: `src/components/painel/TopVendedores.tsx`
- Modify: `src/pages/PainelPage.tsx`

**Interfaces:**
- Consumes: `painelMock.transacoes`, `painelMock.topVendedores`, `formatBRL`, lucide icons.
- Produces: `AtividadeRecente()` — lista das transações recentes; `TopVendedores()` — card de ranking.

**Antes de começar:** carregar a skill `make-interfaces-feel-better`.

- [ ] **Step 1: Criar `src/components/painel/AtividadeRecente.tsx`**

```tsx
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { painelMock, formatBRL } from '../../lib/painel-mock'

const statusLabel: Record<string, { txt: string; cls: string }> = {
  concluido: { txt: 'Concluído', cls: 'text-emerald-400' },
  pendente: { txt: 'Pendente', cls: 'text-[#ffb566]' },
  falhou: { txt: 'Falhou', cls: 'text-red-400' },
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export default function AtividadeRecente() {
  const txs = painelMock.transacoes
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Atividade recente</p>
        <button className="font-mono text-[12px] uppercase tracking-[0.06em] text-[#ff8a3d] hover:underline">Ver tudo</button>
      </div>
      <div className="divide-y divide-white/[0.05]">
        {txs.map((t) => {
          const entrada = t.tipo === 'cash_in'
          const Icon = entrada ? ArrowDownLeft : ArrowUpRight
          const st = statusLabel[t.status]
          return (
            <div key={t.id} className="flex items-center gap-3 py-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${entrada ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/60'}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{t.contraparte}</p>
                <p className="truncate text-[12px] text-white/40">{t.descricao} · {hora(t.data)}</p>
              </div>
              <div className="text-right">
                <p className={`text-sm font-semibold tabular-nums ${entrada ? 'text-emerald-400' : 'text-white'}`}>
                  {entrada ? '+' : '−'} {formatBRL(t.valor)}
                </p>
                <p className={`font-mono text-[10px] uppercase tracking-[0.08em] ${st.cls}`}>{st.txt}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Criar `src/components/painel/TopVendedores.tsx`**

```tsx
import { painelMock, formatBRL } from '../../lib/painel-mock'

export default function TopVendedores() {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Top vendedores</p>
      <div className="mt-4 space-y-1">
        {painelMock.topVendedores.map((v) => {
          const eu = v.nome === 'Você'
          return (
            <div
              key={v.pos}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${eu ? 'border border-[#ff6a00]/25 bg-[#ff6a00]/[0.06]' : ''}`}
            >
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-[12px] font-semibold ${
                v.pos === 1 ? 'bg-[#ffb566]/20 text-[#ffb566]' : 'bg-white/[0.05] text-white/50'
              }`}>
                {v.pos}
              </span>
              <span className={`flex-1 truncate text-sm ${eu ? 'font-semibold text-white' : 'font-medium text-white/80'}`}>{v.nome}</span>
              <span className="font-mono text-[13px] tabular-nums text-white/60">{formatBRL(v.valor)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Compor em `PainelPage.tsx`** (imports + inserir após `GraficoRecebimentos`, lado a lado em telas grandes):

```tsx
import AtividadeRecente from '../components/painel/AtividadeRecente'
import TopVendedores from '../components/painel/TopVendedores'
```
No JSX, após `<GraficoRecebimentos />`:
```tsx
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <AtividadeRecente />
          <TopVendedores />
        </div>
```

- [ ] **Step 4: Verificar typecheck + build + render**

Run: `npx tsc -b` → sem erros. `npm run build` → `✓ built`.
Visual: lista de 5 transações (entradas em verde `+`, saída em branco `−`, status colorido), card de ranking com "Você" destacado em laranja.

- [ ] **Step 5: Commit**

```bash
git add src/components/painel/AtividadeRecente.tsx src/components/painel/TopVendedores.tsx src/pages/PainelPage.tsx
git commit -m "feat(painel): atividade recente e ranking de top vendedores"
```

---

### Task 8: Polish final + verificação integrada

**Files:**
- Modify: qualquer arquivo `src/components/painel/*` que precise de ajuste no polish
- Modify: `src/pages/PainelPage.tsx` (ajustes finos de espaçamento/composição, se necessário)

**Interfaces:** nenhuma nova.

**Antes de começar:** carregar a skill `make-interfaces-feel-better` e revisar a página inteira com os olhos dela.

- [ ] **Step 1: Revisão de polish (checklist)**

Abrir `/painel` e conferir, ajustando o que estiver fora:
- Todos os números usam `tabular-nums` (saldo, stats, valores de transação, ranking).
- Espaçamento vertical consistente entre seções (`space-y-6` no container).
- Nenhum card com blur/borda destoante — todos seguem `border-white/[0.08] bg-black/40 backdrop-blur-xl` (exceto o SaldoCard, que tem tratamento hero próprio, e os banners âmbar).
- Estados de hover presentes em tudo clicável (botões de ação, itens de nav, "Ver tudo", "Ajustar", CTAs de banner).
- Item de nav ativo ("Início") em laranja; nenhum outro item em laranja.
- Contraste de texto legível: rótulos `text-white/40`, corpo `text-white/55`–`text-white/80`, destaque `text-white`.
- Mobile (viewport ~390px): sidebar some, nav inferior aparece, cards empilham, nada corta horizontalmente (sem scroll-x).

- [ ] **Step 2: Aplicar ajustes encontrados**

Corrigir inline o que o checklist apontou. (Sem código pré-escrito aqui — são ajustes finos guiados pela skill; se nada estiver fora, seguir.)

- [ ] **Step 3: Verificação final typecheck + build**

Run: `npx tsc -b`
Expected: sem erros.

Run: `npm run build`
Expected: `✓ built`, sem warnings novos além do "chunk > 500 kB" já pré-existente.

- [ ] **Step 4: Verificação visual desktop + mobile**

- Desktop: `/painel` renderiza a página completa — header, banner verificação, primeiros passos, saldo (com ColorBends), ações, stats, saque auto, gráfico, atividade + ranking, banner WhatsApp. Colapsar sidebar reflui o conteúdo.
- Mobile (DevTools ~390px ou celular via `http://<ip-da-rede>:5173/painel`): nav inferior fixa, seções empilhadas, sem overflow horizontal.

- [ ] **Step 5: Commit final**

```bash
git add src/components/painel src/pages/PainelPage.tsx
git commit -m "polish(painel): revisão de hierarquia, espaçamento e estados de hover"
```

## Self-Review (feito na escrita)

- **Cobertura da spec:** shell (Task 2), saldo com ColorBends (Task 3), ações rápidas + banners + primeiros passos (Task 4), stat cards + saque automático (Task 5), gráfico 7/30 (Task 6), atividade recente + top vendedores (Task 7), dados mock (Task 1), polish/responsivo (Task 8). ✓
- **Só tema escuro, sem toggle:** o shell (Task 2) não inclui botão de tema. ✓
- **ColorBends só no saldo:** único uso de WebGL é na Task 3, opacity 0.40. ✓
- **Consistência de tipos:** `painelMock` definido na Task 1 é consumido por nome exato nas Tasks 2–7 (`saldoReais`, `saldoPorCarteira.principal/plus`, `statsHoje.*`, `trend.d7/d30`, `transacoes[].tipo/valor/contraparte/descricao/data/status`, `topVendedores[].pos/nome/valor`, `autoWithdraw.enabled/chavePix/thresholdReais`, `primeirosPassos[].done/label`, `notificacoes[].lida`). `formatBRL(reais)` recebe reais em todos os usos. ✓
- **Sem funcionalidade real:** nenhum `fetch`, nenhuma query, todos os botões sem handler de negócio (só estado visual local em SaldoCard/GraficoRecebimentos/PainelShell). ✓
- **Portabilidade:** nomes de campo do mock espelham o dashboard real (`saldoPorCarteira`, `statsHoje`, `trend.d7`); componentes isolados por responsabilidade, fáceis de trocar a fonte de dados depois. ✓
