import { useEffect, useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import {
  LayoutDashboard, Users, Percent, Bell, ShieldCheck, Gift, Coins, Settings,
  ArrowLeftRight, MessageCircle, Send, Trophy, KeyRound, CreditCard, Download,
  Megaphone, FileBarChart, LogOut, PanelLeftClose, PanelLeftOpen, MoreHorizontal, X, Timer,
} from 'lucide-react';
import { logoutFn } from '@/lib/api/auth.functions';

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; enabled: boolean };

const NAV: NavItem[] = [
  { to: '/admin', label: 'Visão geral', icon: LayoutDashboard, enabled: true },
  { to: '/admin/usuarios', label: 'Usuários', icon: Users, enabled: true },
  { to: '/admin/transacoes', label: 'Transações', icon: ArrowLeftRight, enabled: true },
  // Separado de Transações porque `card_cobrancas` é uma tabela à parte: uma venda no cartão
  // só vira linha em `transacoes` (e portanto só aparece em /admin/transacoes) depois que o
  // cron card-balance-release libera o saldo.
  { to: '/admin/vendas-cartao', label: 'Vendas no Cartão', icon: CreditCard, enabled: true },
  { to: '/admin/relatorios', label: 'Relatórios', icon: FileBarChart, enabled: true },
  { to: '/admin/afiliados', label: 'Afiliados', icon: Gift, enabled: true },
  { to: '/admin/taxas', label: 'Taxas', icon: Percent, enabled: true },
  { to: '/admin/taxas-whatsapp', label: 'Taxas WhatsApp', icon: MessageCircle, enabled: true },
  { to: '/admin/taxas-cartao', label: 'Taxas Cartão', icon: CreditCard, enabled: true },
  { to: '/admin/envio-em-massa', label: 'Envio em Massa', icon: Send, enabled: true },
  { to: '/admin/tesouraria', label: 'Tesouraria', icon: Coins, enabled: true },
  { to: '/admin/crons', label: 'Crons', icon: Timer, enabled: true },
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
