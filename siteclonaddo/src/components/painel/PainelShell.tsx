import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Home, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Zap, Link2, Mail,
  MessageCircle, Package, Workflow, Receipt, BarChart3, Users, Trophy, Gift,
  Code2, BellRing, Smartphone, ShieldCheck, HelpCircle, Headset, LogOut,
  PanelLeftClose, PanelLeftOpen, Bell, MoreHorizontal,
} from 'lucide-react'
import { painelMock } from '../../lib/painel-mock'

type NavItem = { label: string; icon: typeof Home; to?: string }
type NavGroup = { heading?: string; items: NavItem[] }

const NAV: NavGroup[] = [
  {
    items: [
      { label: 'Início', icon: Home, to: '/painel' },
      { label: 'Receber', icon: ArrowDownLeft, to: '/painel/receber' },
      { label: 'Enviar', icon: ArrowUpRight, to: '/painel/enviar' },
      { label: 'Transferir', icon: ArrowLeftRight, to: '/painel/transferir' },
      { label: 'Saque Automático', icon: Zap, to: '/painel/saque-automatico' },
    ],
  },
  {
    heading: 'Vendas',
    items: [
      { label: 'Link de pagamento', icon: Link2, to: '/painel/link-pagamento' },
      { label: 'Cobrar por Email', icon: Mail, to: '/painel/cobrar-email' },
      { label: 'Cobrar por WhatsApp', icon: MessageCircle, to: '/painel/cobrar-whatsapp' },
      { label: 'Produtos', icon: Package, to: '/painel/produtos' },
      { label: 'Meus Fluxos', icon: Workflow, to: '/painel/meus-fluxos' },
      { label: 'Extrato', icon: Receipt, to: '/painel/extrato' },
      { label: 'Relatórios', icon: BarChart3, to: '/painel/relatorios' },
      { label: 'Inscritos', icon: Users },
    ],
  },
  {
    heading: 'Comunidade',
    items: [
      { label: 'Contatos', icon: Users },
      { label: 'Conquistas', icon: Trophy, to: '/painel/conquistas' },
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
  const { pathname } = useLocation()
  const active = item.to ? pathname === item.to : false
  const className = `group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
    active ? 'bg-white/[0.05] text-white' : 'text-white/55 hover:bg-white/[0.03] hover:text-white'
  } ${collapsed ? 'justify-center px-0' : ''}`
  const iconClass = `h-[18px] w-[18px] shrink-0 ${active ? 'text-[#ff8a3d]' : 'text-white/45 group-hover:text-white/70'}`

  if (item.to) {
    return (
      <Link to={item.to} title={collapsed ? item.label : undefined} className={className}>
        <Icon className={iconClass} />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    )
  }

  return (
    <button title={collapsed ? item.label : undefined} className={className}>
      <Icon className={iconClass} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </button>
  )
}

export default function PainelShell({ children, title }: { children: ReactNode; title: string }) {
  const [collapsed, setCollapsed] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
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
              <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff6a00] px-1 text-[10px] font-bold text-white tabular-nums">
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
            { label: 'Início', icon: Home, to: '/painel' },
            { label: 'Receber', icon: ArrowDownLeft, to: '/painel/receber' },
            { label: 'Enviar', icon: ArrowUpRight, primary: true, to: '/painel/enviar' },
            { label: 'Extrato', icon: Receipt, to: '/painel/extrato' },
            { label: 'Mais', icon: MoreHorizontal, onClick: () => setMoreOpen(true) },
          ].map((it) => {
            const Icon = it.icon
            const active = 'to' in it && it.to === pathname
            const content = (
              <>
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full ${
                    'primary' in it && it.primary ? 'btn-brand text-white' : active ? 'text-[#ff8a3d]' : ''
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                {it.label}
              </>
            )
            const className = `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors active:scale-[0.96] ${
              active ? 'text-white' : 'text-white/55 hover:text-white'
            }`
            return typeof it.to === 'string' ? (
              <Link key={it.label} to={it.to} className={className}>
                {content}
              </Link>
            ) : (
              <button
                key={it.label}
                onClick={'onClick' in it ? it.onClick : undefined}
                className={className}
              >
                {content}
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
