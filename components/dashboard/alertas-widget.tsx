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
