'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { formatBRL } from '@/src/domain/money';
import { tempoRelativo } from '@/components/format';
import { DIRECAO_LABELS, ESTADO_LABELS, ESTADO_BADGE_CLASS, type Direcao, type Estado } from '@/src/domain/transacao';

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

const LIMIT = 20;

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
    <main className="mx-auto w-full max-w-[1100px] p-4 lg:p-8">
      <header className="anim-up">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Extrato</h1>
        <p className="mt-1 text-sm text-fg-muted">Acompanhe suas entradas e saídas.</p>
      </header>

      <div className="anim-up-1 mt-6 space-y-3 glass-card rounded-[20px] p-4">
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

      <div className="anim-up-2 mt-4">
        {loading && <p className="text-sm text-fg-muted">Carregando...</p>}

        {!loading && error && (
          <div className="glass-card rounded-[20px] p-6 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={() => fetchPage(0, false)} className="mt-2 text-sm text-primary underline">
              Tentar novamente
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="glass-card rounded-[20px] p-6 text-center">
            <p className="text-sm text-fg-muted">Nenhuma transação encontrada para este filtro.</p>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <p className="mb-2 text-xs text-fg-subtle">{total} transaç{total === 1 ? 'ão' : 'ões'}</p>
            <div className="glass-card rounded-[20px] p-2">
              <ul className="divide-y divide-border/60">
                {items.map((tx) => {
                  const entrada = tx.direcao === 'cash_in';
                  const Icon = entrada ? ArrowDownLeft : ArrowUpRight;
                  return (
                    <li key={tx.id}>
                      <Link href={`/app/extrato/${tx.id}`}
                            className="lift flex items-center gap-3 rounded-xl p-3">
                        <span className={`flex size-10 shrink-0 items-center justify-center rounded-full glass-inset ${entrada ? 'text-success' : 'text-destructive'}`}>
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">{tx.contraparte ?? '—'}</p>
                          <p className="truncate text-xs text-fg-muted">
                            {tempoRelativo(tx.createdAt)} · {DIRECAO_LABELS[tx.direcao]}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className={`tnum text-sm font-semibold ${entrada ? 'text-success' : 'text-destructive'}`}>
                            {entrada ? '+' : '−'} {formatBRL(tx.liquidoCents)}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${ESTADO_BADGE_CLASS[tx.estado]}`}>
                            {ESTADO_LABELS[tx.estado]}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            {hasMore && (
              <button onClick={() => fetchPage(items.length, true)} disabled={loadingMore}
                      className="mt-3 w-full rounded-md border bg-secondary py-2 text-sm">
                {loadingMore ? 'Carregando...' : 'Carregar mais'}
              </button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
