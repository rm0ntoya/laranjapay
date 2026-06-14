'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';

interface NotificacaoItem {
  id: string;
  tipo: string;
  titulo: string;
  mensagem: string;
  lida: boolean;
  createdAt: string;
}

export default function NotificacoesBell() {
  const [items, setItems] = useState<NotificacaoItem[]>([]);
  const [naoLidas, setNaoLidas] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const fetchItems = useCallback(async () => {
    try {
      const res = await fetch('/api/notificacoes');
      if (!res.ok) return;
      const j = await res.json();
      setItems(j.items);
      setNaoLidas(j.naoLidas);
    } catch {
      // falha silenciosa — sino simplesmente não atualiza
    }
  }, []);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  async function onMarkRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, lida: true } : n)));
    setNaoLidas((prev) => Math.max(0, prev - 1));
    try {
      const res = await fetch(`/api/notificacoes/${id}/ler`, { method: 'POST' });
      if (!res.ok) await fetchItems();
    } catch {
      await fetchItems();
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notificações"
        className="relative flex size-11 items-center justify-center rounded-md transition-colors duration-150 hover:bg-accent"
      >
        <Bell className="size-5 text-fg-muted" />
        {naoLidas > 0 && (
          <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-destructive-foreground">
            {naoLidas > 9 ? '9+' : naoLidas}
          </span>
        )}
      </button>

      {open && (
        <div className="anim-up absolute right-0 top-14 z-20 w-80 max-w-[90vw] glass-panel rounded-2xl p-2 shadow-lg">
          <p className="px-2 py-1.5 text-sm font-semibold text-foreground">Notificações</p>
          {items.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-fg-muted">Nenhuma notificação ainda.</p>
          )}
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onMarkRead(n.id)}
                className={`lift relative block w-full rounded-xl p-2 text-left text-sm ${n.lida ? '' : 'bg-accent'}`}
              >
                {!n.lida && <span className="absolute left-1 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-primary" />}
                <p className="pl-3 font-medium text-foreground">{n.titulo}</p>
                <p className="pl-3 text-xs text-fg-muted">{n.mensagem}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
