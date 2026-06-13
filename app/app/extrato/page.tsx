'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatBRL } from '@/src/domain/money';

type Direcao = 'cash_in' | 'cash_out';
type Estado = 'pending_payment' | 'processing' | 'confirmed' | 'completed' | 'failed' | 'rejected' | 'expired';

interface TransacaoItem {
  id: string;
  direcao: Direcao;
  estado: Estado;
  valorBaseCents: number;
  taxaCents: number;
  liquidoCents: number;
  contraparte: string | null;
  createdAt: string;
}

const DIRECAO_LABELS: Record<Direcao, string> = {
  cash_in: 'Entrada',
  cash_out: 'Saída',
};

const ESTADO_LABELS: Record<Estado, string> = {
  pending_payment: 'Pendente',
  processing: 'Processando',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  failed: 'Falhou',
  rejected: 'Rejeitado',
  expired: 'Expirado',
};

const ESTADO_BADGE_CLASS: Record<Estado, string> = {
  pending_payment: 'bg-warning/20 text-warning',
  processing: 'bg-warning/20 text-warning',
  confirmed: 'bg-success/20 text-success',
  completed: 'bg-success/20 text-success',
  failed: 'bg-destructive/20 text-destructive',
  rejected: 'bg-destructive/20 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

const LIMIT = 20;

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export default function ExtratoPage() {
  const [items, setItems] = useState<TransacaoItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [direcao, setDirecao] = useState('');
  const [estado, setEstado] = useState('');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [busca, setBusca] = useState('');
  const [buscaInput, setBuscaInput] = useState('');
  const [periodoError, setPeriodoError] = useState<string | null>(null);

  const fetchPage = useCallback(async (offset: number, append: boolean) => {
    if (de && ate && de > ate) {
      setPeriodoError('O período final não pode ser anterior ao inicial.');
      setLoading(false);
      return;
    }
    setPeriodoError(null);
    if (append) setLoadingMore(true); else setLoading(true);
    setError(null);

    const params = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
    if (direcao) params.set('direcao', direcao);
    if (estado) params.set('estado', estado);
    if (de) params.set('de', de);
    if (ate) params.set('ate', ate);
    if (busca) params.set('busca', busca);

    try {
      const res = await fetch(`/api/transacoes?${params}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erro ao carregar o extrato.');
        return;
      }
      const j = await res.json();
      setItems((prev) => (append ? [...prev, ...j.items] : j.items));
      setTotal(j.total);
      setHasMore(j.hasMore);
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [direcao, estado, de, ate, busca]);

  useEffect(() => { fetchPage(0, false); }, [fetchPage]);

  function onSubmitBusca(e: React.FormEvent) {
    e.preventDefault();
    setBusca(buscaInput.trim());
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-bold">Extrato</h1>

      <div className="mt-4 space-y-3 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1">
            <label htmlFor="filtro-tipo" className="text-xs text-muted-foreground">Tipo</label>
            <select id="filtro-tipo" value={direcao} onChange={(e) => setDirecao(e.target.value)}
                    className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Todos</option>
              <option value="cash_in">Entrada</option>
              <option value="cash_out">Saída</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="filtro-status" className="text-xs text-muted-foreground">Status</label>
            <select id="filtro-status" value={estado} onChange={(e) => setEstado(e.target.value)}
                    className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Todos</option>
              {Object.entries(ESTADO_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="filtro-de" className="text-xs text-muted-foreground">De</label>
            <input id="filtro-de" type="date" value={de} onChange={(e) => setDe(e.target.value)}
                   className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="filtro-ate" className="text-xs text-muted-foreground">Até</label>
            <input id="filtro-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)}
                   className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
        </div>
        <form onSubmit={onSubmitBusca} className="flex gap-2">
          <label htmlFor="filtro-busca" className="sr-only">Buscar por contraparte</label>
          <input id="filtro-busca" value={buscaInput} onChange={(e) => setBuscaInput(e.target.value)}
                 placeholder="Buscar por contraparte"
                 className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
          <button type="submit" className="rounded-md border bg-secondary px-4 text-sm">Buscar</button>
        </form>
        {periodoError && <p role="alert" className="text-sm text-destructive">{periodoError}</p>}
      </div>

      <div className="mt-4 space-y-2">
        {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}

        {!loading && error && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={() => fetchPage(0, false)} className="mt-2 text-sm text-primary underline">
              Tentar novamente
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-muted-foreground">Nenhuma transação encontrada para este filtro.</p>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <p className="text-xs text-muted-foreground">{total} transaç{total === 1 ? 'ão' : 'ões'}</p>
            <ul className="space-y-2">
              {items.map((tx) => (
                <li key={tx.id}>
                  <Link href={`/app/extrato/${tx.id}`}
                        className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent">
                    <div>
                      <p className="font-medium">{tx.contraparte ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(tx.createdAt)} · {DIRECAO_LABELS[tx.direcao]}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Bruto {formatBRL(tx.valorBaseCents)} · Taxa {formatBRL(tx.taxaCents)} · Líquido {formatBRL(tx.liquidoCents)}
                      </p>
                    </div>
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${ESTADO_BADGE_CLASS[tx.estado]}`}>
                      {ESTADO_LABELS[tx.estado]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {hasMore && (
              <button onClick={() => fetchPage(items.length, true)} disabled={loadingMore}
                      className="w-full rounded-md border bg-secondary py-2 text-sm">
                {loadingMore ? 'Carregando...' : 'Carregar mais'}
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
