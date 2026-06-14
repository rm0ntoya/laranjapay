'use client';
import { useCallback, useEffect, useState } from 'react';
import { formatBRL } from '@/src/domain/money';
import { EntradasSaidasChart, SaldoChart, type SeriePonto } from './charts';

interface RelatorioResultado {
  serie: SeriePonto[];
  totalTaxasCents: number;
  volumeCents: number;
  ticketMedioCents: number;
  totalTransacoes: number;
}

export default function RelatoriosPage() {
  const [data, setData] = useState<RelatorioResultado | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [agrupamento, setAgrupamento] = useState('dia');
  const [periodoError, setPeriodoError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (de && ate && de > ate) {
      setPeriodoError('O período final não pode ser anterior ao inicial.');
      setLoading(false);
      return;
    }
    setPeriodoError(null);
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ agrupamento });
    if (de) params.set('de', de);
    if (ate) params.set('ate', ate);

    try {
      const res = await fetch(`/api/relatorios?${params}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erro ao carregar os relatórios.');
        return;
      }
      setData(await res.json());
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [de, ate, agrupamento]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <main className="mx-auto w-full max-w-[1100px] p-4 lg:p-8">
      <h1 className="text-2xl font-bold tracking-tight anim-up">Relatórios</h1>
      <p className="mt-1 text-sm text-fg-muted anim-up">Acompanhe entradas, saídas e o saldo do seu período.</p>

      <div className="mt-6 flex flex-wrap gap-3 glass-card rounded-[20px] p-4 anim-up-1">
        <div className="space-y-1">
          <label htmlFor="rel-de" className="text-xs text-fg-muted">De</label>
          <input id="rel-de" type="date" value={de} onChange={(e) => setDe(e.target.value)}
                 className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="rel-ate" className="text-xs text-fg-muted">Até</label>
          <input id="rel-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)}
                 className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="rel-agrupamento" className="text-xs text-fg-muted">Agrupar por</label>
          <select id="rel-agrupamento" value={agrupamento} onChange={(e) => setAgrupamento(e.target.value)}
                  className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="dia">Dia</option>
            <option value="semana">Semana</option>
            <option value="mes">Mês</option>
          </select>
        </div>
      </div>
      {periodoError && <p role="alert" className="mt-2 text-sm text-destructive">{periodoError}</p>}

      <div className="mt-4 space-y-4">
        {loading && <p className="text-sm text-fg-muted">Carregando...</p>}

        {!loading && error && (
          <div className="glass-card rounded-[20px] p-4 text-center anim-fade">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={fetchData} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
          </div>
        )}

        {!loading && !error && data && data.totalTransacoes === 0 && (
          <div className="glass-card rounded-[20px] p-4 text-center anim-fade">
            <p className="text-sm text-fg-muted">Nenhuma transação neste período.</p>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="glass-card rounded-[20px] p-4 anim-up-1">
                <p className="text-xs text-fg-muted">Volume movimentado</p>
                <p className="text-lg font-semibold tnum">{formatBRL(data.volumeCents)}</p>
              </div>
              <div className="glass-card rounded-[20px] p-4 anim-up-2">
                <p className="text-xs text-fg-muted">Taxas pagas</p>
                <p className="text-lg font-semibold tnum">{formatBRL(data.totalTaxasCents)}</p>
              </div>
              <div className="glass-card rounded-[20px] p-4 anim-up-3">
                <p className="text-xs text-fg-muted">Ticket médio</p>
                <p className="text-lg font-semibold tnum">{formatBRL(data.ticketMedioCents)}</p>
              </div>
            </div>

            <div className="glass-card rounded-[20px] p-6 anim-up-2">
              <h2 className="text-sm font-medium">Entradas × saídas</h2>
              <EntradasSaidasChart serie={data.serie} />
            </div>

            <div className="glass-card rounded-[20px] p-6 anim-up-3">
              <h2 className="text-sm font-medium">Saldo ao longo do tempo</h2>
              <SaldoChart serie={data.serie} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
