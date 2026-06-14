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
        <span className="tnum text-sm font-semibold text-foreground lg:hidden">
          {saldo === null ? '' : formatBRL(saldo)}
        </span>
        <NotificacoesBell />
        <div className="lg:hidden"><ThemeToggle /></div>
      </div>
    </header>
  );
}
