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
