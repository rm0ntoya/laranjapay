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

  async function sair() {
    try { await fetch('/api/auth/sair', { method: 'POST' }); } catch {}
    window.location.href = '/entrar';
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] flex-col border-r border-border bg-card lg:flex">
      <div className="flex h-[var(--header-h)] items-center gap-2 px-5">
        {/* TODO: trocar por <Image src="/logo-full.png" .../> quando o PNG existir (DESingv2 §0.3) */}
        <div className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">U</div>
        <span className="text-lg font-bold text-foreground">ultrapay</span>
      </div>

      <div className="mx-3 mb-2 rounded-lg border border-border bg-surface-2 px-3 py-2.5">
        <div className="text-[11px] font-medium uppercase tracking-wide text-fg-subtle">Saldo disponível</div>
        <div className="tnum text-base font-bold text-foreground">{saldo === null ? '—' : formatBRL(saldo)}</div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
        {PRIMARY_NAV.map((item) => <NavLink key={item.href} {...item} active={isActive(item.href)} />)}
        <div className="my-3 h-px bg-border" />
        {SECONDARY_NAV.map((item) => <NavLink key={item.href} {...item} active={isActive(item.href)} />)}
      </nav>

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
          <button type="button" onClick={sair} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:bg-accent hover:text-foreground">
            <LogOut className="size-4" /> Sair
          </button>
        </div>
      </div>
    </aside>
  );
}
