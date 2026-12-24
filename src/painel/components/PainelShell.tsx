import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import {
  Home, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Zap, Link2, Mail,
  MessageCircle, Package, Workflow, Bot, Receipt, BarChart3, Users, Trophy, Gift,
  Code2, BellRing, Smartphone, ShieldCheck, HelpCircle, Headset, LogOut,
  PanelLeftClose, PanelLeftOpen, Bell, MoreHorizontal, Camera, ChevronDown,
  Sparkles, Search, BadgeCheck, Calculator, CalendarClock, Download, CreditCard,
} from 'lucide-react'
import ManagerDialog from './ManagerDialog'
import AnnouncementModal from './AnnouncementModal'
import { TransferProvider } from '@/components/app/TransferModals'
import { listarNotificacoesFn, marcarLidaFn } from '@/lib/api/notificacoes.functions'
import { getAchievementsFn } from '@/lib/api/achievements.functions'
import { logoutFn } from '@/lib/api/auth.functions'
import { useIdleTimeout, clearRememberMe } from '@/hooks/useIdleTimeout'
import { isStandalonePWA } from '@/lib/pwa'
import { ImpersonationBanner } from '@/components/ImpersonationBanner'
import { touchSessionFn } from '@/lib/api/session.functions'
import laranjaPayIcon from '@/assets/laranajapay-icon.png'

type NavItem = { label: string; icon: typeof Home; to?: string }
type NavGroup = { heading?: string; items: NavItem[] }

const NAV: NavGroup[] = [
  {
    items: [
      { label: 'Início', icon: Home, to: '/app' },
      { label: 'Receber', icon: ArrowDownLeft, to: '/app/receber' },
      { label: 'Enviar', icon: ArrowUpRight, to: '/app/enviar' },
      { label: 'Transferir', icon: ArrowLeftRight, to: '/app/transferir' },
      { label: 'Saque Automático', icon: Zap, to: '/app/saque-automatico' },
    ],
  },
  {
    heading: 'Vendas',
    items: [
      { label: 'Link de pagamento', icon: Link2, to: '/app/links' },
      { label: 'Scripts', icon: Download, to: '/scripts' },
      { label: 'Cobrar por Email', icon: Mail, to: '/app/cobrar-email' },
      { label: 'Cobrar por WhatsApp', icon: MessageCircle, to: '/app/cobrar-whatsapp' },
      { label: 'Produtos', icon: Package, to: '/app/produtos' },
      { label: 'Meus Fluxos', icon: Workflow, to: '/app/meus-fluxos' },
      { label: 'Meus Bots', icon: Bot, to: '/app/bots' },
      { label: 'Extrato', icon: Receipt, to: '/app/extrato' },
      // Item próprio porque venda no cartão NÃO aparece no Extrato até o saldo ser liberado
      // (o extrato lê `transacoes`, e cartão só vira transação na liberação pós-liquidação).
      { label: 'Vendas no cartão', icon: CreditCard, to: '/app/vendas-cartao' },
      { label: 'Relatórios', icon: BarChart3, to: '/app/relatorios' },
      { label: 'Inscritos', icon: Users, to: '/app/inscritos' },
    ],
  },
  {
    heading: 'Comunidade',
    items: [
      { label: 'Contatos', icon: Users, to: '/app/contatos' },
      { label: 'Conquistas', icon: Trophy, to: '/app/conquistas' },
      { label: 'Afiliados', icon: Gift, to: '/app/afiliados' },
    ],
  },
  {
    heading: 'Ferramentas',
    items: [
      { label: 'Consultar Chave PIX', icon: Search, to: '/app/consultar-chave' },
      { label: 'Validar CPF/CNPJ', icon: BadgeCheck, to: '/app/validar-documento' },
      { label: 'Simulador de Taxas', icon: Calculator, to: '/app/simulador-taxas' },
      { label: 'Calculadora de Dia Útil', icon: CalendarClock, to: '/app/dia-util' },
      { label: 'Selo LaranjaPay', icon: Sparkles, to: '/app/selo' },
    ],
  },
  {
    heading: 'Lovable',
    items: [
      { label: 'Créditos Lovable', icon: Zap, to: '/app/lovable' },
    ],
  },
  {
    heading: 'Conta',
    items: [
      { label: 'API', icon: Code2, to: '/app/api' },
      { label: 'Lembretes', icon: BellRing, to: '/app/config/lembretes' },
      { label: 'Meu WhatsApp', icon: Smartphone, to: '/app/config/whatsapp' },
      { label: 'Segurança', icon: ShieldCheck, to: '/app/config/seguranca' },
      { label: 'Ajuda', icon: HelpCircle, to: '/app/ajuda' },
    ],
  },
]

const PAGE_TITLES: Record<string, string> = {
  '/app': 'Início',
  '/app/receber': 'Receber',
  '/app/enviar': 'Enviar',
  '/app/transferir': 'Transferir',
  '/app/saque-automatico': 'Saque Automático',
  '/app/links': 'Link de pagamento',
  '/app/cobrar-email': 'Cobrar por Email',
  '/app/cobrar-whatsapp': 'Cobrar por WhatsApp',
  '/app/produtos': 'Produtos',
  '/app/meus-fluxos': 'Meus Fluxos',
  '/app/bots': 'Meus Bots',
  '/app/extrato': 'Extrato',
  '/app/relatorios': 'Relatórios',
  '/app/inscritos': 'Inscritos',
  '/app/contatos': 'Contatos',
  '/app/conquistas': 'Conquistas',
  '/app/afiliados': 'Afiliados',
  '/app/consultar-chave': 'Consultar Chave PIX',
  '/app/validar-documento': 'Validar CPF/CNPJ',
  '/app/simulador-taxas': 'Simulador de Taxas',
  '/app/dia-util': 'Calculadora de Dia Útil',
  '/app/selo': 'Selo LaranjaPay',
  '/app/lovable': 'Créditos Infinitos Lovable',
  '/app/api': 'API',
  '/app/config/lembretes': 'Lembretes',
  '/app/config/whatsapp': 'Meu WhatsApp',
  '/app/config/seguranca': 'Segurança',
  '/app/ajuda': 'Ajuda',
}

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const first = partes[0][0] ?? ''
  const last = partes.length > 1 ? partes[partes.length - 1][0] ?? '' : ''
  return (first + last).toUpperCase()
}

function NavLink({ item, collapsed, pathname }: { item: NavItem; collapsed: boolean; pathname: string }) {
  const Icon = item.icon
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

function PainelShellInner({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const title = PAGE_TITLES[pathname] ?? 'LaranjaPay'

  // Notificações reais (topbar) + marcar como lida.
  const { data: notificacoes = [] } = useQuery({
    queryKey: ['notificacoes'],
    queryFn: () => listarNotificacoesFn(),
  })
  const marcarLida = useMutation({
    mutationFn: (id: string) => marcarLidaFn({ data: { id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notificacoes'] }),
  })
  const unread = notificacoes.filter((n) => !n.lida).length

  // Nome/iniciais/progresso reais.
  const { data: ach } = useQuery({
    queryKey: ['achievements'],
    queryFn: () => getAchievementsFn(),
    staleTime: 5 * 60_000,
  })
  const nome = ach && ach.loggedIn ? ach.userNome : 'Você'
  const primeiroNome = nome.split(' ')[0]
  const iniciais = iniciaisDe(nome)
  const progressoPct = ach && ach.loggedIn ? ach.progressoPct : 0

  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false)
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  // Painel sempre escuro (redesign cinematográfico).
  useEffect(() => {
    document.documentElement.classList.add('dark')
  }, [])

  const handleLogout = useCallback(async () => {
    clearRememberMe()
    await logoutFn()
    navigate({ to: '/' })
  }, [navigate])

  const handleIdleLogout = useCallback(async () => {
    clearRememberMe()
    await logoutFn()
    navigate({ to: '/auth' })
  }, [navigate])

  // Mesma sessão do AppShell: informa se é PWA instalado e lê a preferência de logout.
  // A queryKey é compartilhada de propósito — os dois shells falam da mesma sessão.
  const { data: sessionInfo } = useQuery({
    queryKey: ['session-info'],
    queryFn: () => touchSessionFn({ data: { standalone: isStandalonePWA() } }),
    staleTime: Infinity,
    retry: false,
  })

  useIdleTimeout(handleIdleLogout, {
    mode: sessionInfo?.mode,
    enabled: sessionInfo?.autoLogout.enabled,
    minutes: sessionInfo?.autoLogout.minutes,
  })

  const sidebarW = collapsed ? 'lg:w-[4.75rem]' : 'lg:w-64'
  const contentPad = collapsed ? 'lg:pl-[4.75rem]' : 'lg:pl-64'

  return (
    <div className="lp-cinematic min-h-dvh overflow-x-hidden bg-[#050505] text-white">
      <ImpersonationBanner />
      {/* Sidebar desktop */}
      <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/[0.06] bg-[#0a0705]/80 backdrop-blur-xl transition-[width] duration-300 lg:flex ${sidebarW}`}>
        <div className={`flex items-center py-5 ${collapsed ? 'justify-center px-2' : 'justify-between pl-5 pr-3'}`}>
          <Link to="/app" className="flex items-center gap-2.5">
            <img src={laranjaPayIcon} alt="LaranjaPay" className="h-8 w-8 rounded-lg" />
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
                <NavLink key={item.label} item={item} collapsed={collapsed} pathname={pathname} />
              ))}
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-white/[0.06] p-3">
          <button
            onClick={() => setManagerOpen(true)}
            title={collapsed ? 'Falar com gerente' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.04] hover:text-white ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <Headset className="h-[18px] w-[18px] shrink-0 text-[#ff8a3d]" />
            {!collapsed && 'Falar com gerente'}
          </button>
          <button
            onClick={handleLogout}
            title={collapsed ? 'Sair' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.04] hover:text-white ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && 'Sair'}
          </button>
        </div>
      </aside>

      {/* Topbar */}
      <header className={`sticky top-0 z-20 flex h-16 min-w-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-black/40 px-3 backdrop-blur-xl transition-[padding] duration-300 sm:gap-3 sm:px-4 ${contentPad}`}>
        <div className="flex min-w-0 items-center gap-2.5 lg:pl-4">
          <img src={laranjaPayIcon} alt="LaranjaPay" className="h-7 w-7 shrink-0 rounded-lg lg:hidden" />
          <h1 className="truncate text-base font-medium tracking-tight sm:text-lg">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {/* Barra de meta */}
          <Link
            to="/app/conquistas"
            title={`${progressoPct}% rumo à próxima meta`}
            className="hidden items-center gap-2 rounded-xl border border-white/[0.08] px-2.5 py-1.5 transition-colors hover:border-[#ff8a3d]/40 sm:flex"
          >
            <Trophy className="h-3.5 w-3.5 shrink-0 text-[#ff8a3d]" />
            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/[0.08] md:w-20">
              <div className="h-full rounded-full bg-gradient-to-r from-[#ff6a00] to-[#ffb566]" style={{ width: `${progressoPct}%` }} />
            </div>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-white/60">{progressoPct}%</span>
          </Link>

          {/* Notificações */}
          <div className="relative" ref={notifRef}>
            <button
              aria-label="Notificações"
              onClick={() => {
                setNotifOpen((v) => !v)
                setProfileOpen(false)
              }}
              className="relative grid h-10 w-10 place-items-center rounded-xl text-white/60 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              <Bell className="h-[18px] w-[18px]" />
              {unread > 0 && (
                <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff6a00] px-1 text-[10px] font-bold text-white tabular-nums">
                  {unread}
                </span>
              )}
            </button>
            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-12 z-40 w-[calc(100vw-1.5rem)] max-w-xs overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0705] shadow-2xl sm:w-80"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
                    <p className="text-[13.5px] font-semibold text-white">Notificações</p>
                    <span className="flex items-center gap-1 rounded-full bg-[#ff6a00]/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wide text-[#ff8a3d]">
                      <Sparkles className="h-2.5 w-2.5" /> Beta
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notificacoes.length === 0 ? (
                      <div className="grid place-items-center gap-2 px-4 py-10 text-center">
                        <Bell className="h-8 w-8 text-white/30" />
                        <p className="text-[13px] text-white/50">Nenhuma notificação ainda.</p>
                      </div>
                    ) : (
                      notificacoes.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => !n.lida && marcarLida.mutate(n.id)}
                          className={`flex w-full gap-2.5 border-b border-white/[0.04] px-4 py-3 text-left last:border-0 ${!n.lida ? 'bg-white/[0.02]' : ''}`}
                        >
                          <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${!n.lida ? 'bg-[#ff6a00]' : 'bg-white/15'}`} />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-white/85">{n.titulo}</p>
                            <p className="truncate text-[12px] text-white/50">{n.mensagem}</p>
                            <p className="mt-0.5 text-[11px] text-white/30">{n.tempo}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Perfil */}
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => {
                setProfileOpen((v) => !v)
                setNotifOpen(false)
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] py-1.5 pl-1.5 pr-2 transition-colors hover:border-white/[0.15] sm:gap-2 sm:pr-3"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-[12px] font-semibold text-white">
                {iniciais}
              </span>
              <span className="hidden text-[13px] font-medium text-white/80 sm:block">{primeiroNome}</span>
              <ChevronDown className="hidden h-3.5 w-3.5 text-white/40 sm:block" />
            </button>
            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-12 z-40 w-52 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0705] p-1.5 shadow-2xl"
                >
                  <Link
                    to="/app/config/seguranca"
                    onClick={() => setProfileOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                  >
                    <Camera className="h-4 w-4 text-white/45" /> Editar foto
                  </Link>
                  <div className="my-1 h-px bg-white/[0.06]" />
                  <button
                    onClick={() => {
                      setProfileOpen(false)
                      handleLogout()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium text-red-400/90 transition-colors hover:bg-red-500/10"
                  >
                    <LogOut className="h-4 w-4" /> Sair
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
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
            { label: 'Início', icon: Home, to: '/app' },
            { label: 'Receber', icon: ArrowDownLeft, to: '/app/receber' },
            { label: 'Enviar', icon: ArrowUpRight, primary: true, to: '/app/enviar' },
            { label: 'Extrato', icon: Receipt, to: '/app/extrato' },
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
                const className = 'flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-white/80 hover:bg-white/[0.04]'
                return item.to ? (
                  <Link key={item.label} to={item.to} onClick={() => setMoreOpen(false)} className={className}>
                    <Icon className="h-5 w-5 text-[#ff8a3d]" /> {item.label}
                  </Link>
                ) : (
                  <button key={item.label} className={className}>
                    <Icon className="h-5 w-5 text-[#ff8a3d]" /> {item.label}
                  </button>
                )
              })}
              <button
                onClick={() => {
                  setMoreOpen(false)
                  setManagerOpen(true)
                }}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-white/80 hover:bg-white/[0.04]"
              >
                <Headset className="h-5 w-5 text-[#ff8a3d]" /> Falar com gerente
              </button>
            </div>
          </div>
        </div>
      )}

      <ManagerDialog open={managerOpen} onClose={() => setManagerOpen(false)} />
      <AnnouncementModal />
    </div>
  )
}

export default function PainelShell({ children }: { children: ReactNode; title?: string }) {
  return (
    <TransferProvider>
      <PainelShellInner>{children}</PainelShellInner>
    </TransferProvider>
  )
}
