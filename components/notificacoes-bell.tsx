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
        className="relative flex size-10 items-center justify-center rounded-full hover:bg-accent"
      >
        <Bell className="size-5" />
        {naoLidas > 0 && (
          <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-destructive-foreground">
            {naoLidas > 9 ? '9+' : naoLidas}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-20 w-80 max-w-[90vw] rounded-lg border bg-card p-2 shadow-lg">
          <p className="px-2 py-1 text-sm font-semibold">Notificações</p>
          {items.length === 0 && (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">Nenhuma notificação ainda.</p>
          )}
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onMarkRead(n.id)}
                className={`block w-full rounded-md p-2 text-left text-sm transition-colors hover:bg-accent ${n.lida ? '' : 'bg-primary/5'}`}
              >
                <p className="font-medium">{n.titulo}</p>
                <p className="text-xs text-muted-foreground">{n.mensagem}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
