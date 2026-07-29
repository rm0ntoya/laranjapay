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
