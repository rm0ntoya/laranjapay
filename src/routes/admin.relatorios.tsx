import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { TrendChart, formatTrendDate } from '@/components/ui-pro/TrendChart';
import { getAdminSeriesFn, getAdminReceitaPorCarteiraFn } from '@/lib/api/admin-metrics-series.functions';
import { exportarCsvTransacoesFn } from '@/lib/api/admin-relatorios.functions';

export const Route = createFileRoute('/admin/relatorios')({
  head: () => ({ meta: [{ title: 'Admin — Relatórios' }] }),
  component: AdminRelatorios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);
const CORES = ['#ff6a00', '#0ea5e9', '#10b981', '#a855f7', '#f59e0b'];

function AdminRelatorios() {
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [exportando, setExportando] = useState(false);

  const { data: serie } = useQuery({ queryKey: ['admin-serie', '30d'], queryFn: () => getAdminSeriesFn({ data: { periodo: '30d' } }) });
  const { data: receita } = useQuery({ queryKey: ['admin-receita-carteira', '30d'], queryFn: () => getAdminReceitaPorCarteiraFn({ data: { periodo: '30d' } }) });

  const trendData = (serie ?? []).map((p) => ({ date: p.data, value: p.entradasCents / 100 }));
  const receitaChart = (receita ?? []).map((r) => ({ nome: r.wallet, valor: r.receitaCents }));

  async function baixarCsv() {
    setExportando(true);
    try {
      const { csv } = await exportarCsvTransacoesFn({ data: { de: de || undefined, ate: ate || undefined } });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transacoes-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        subtitle="Visão consolidada de entradas, receita por carteira e exportação de dados."
        actions={
          <button
            onClick={baixarCsv}
            disabled={exportando}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {exportando ? 'Gerando…' : 'Exportar CSV'}
          </button>
        }
      >
        <div className="flex flex-wrap gap-2">
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        </div>
      </PageHeader>

      <div className="rounded-3xl border border-border bg-card p-5">
        <p className="mb-3 text-sm font-semibold text-foreground">Entradas — últimos 30 dias</p>
        <TrendChart data={trendData} valueFormatter={(v) => brl(v * 100)} dateFormatter={formatTrendDate} label="Entradas" height={260} />
      </div>

      <div className="rounded-3xl border border-border bg-card p-5">
        <p className="mb-3 text-sm font-semibold text-foreground">Receita de taxas por carteira</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={receitaChart}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="nome" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
              <YAxis tickFormatter={(v) => brl(Number(v))} width={80} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
              <Tooltip
                formatter={(v) => brl(Number(v))}
                contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12 }}
                itemStyle={{ color: 'var(--foreground)' }}
                labelStyle={{ color: 'var(--muted-foreground)' }}
              />
              <Bar dataKey="valor" radius={[6, 6, 0, 0]}>
                {receitaChart.map((c, i) => <Cell key={c.nome} fill={CORES[i % CORES.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
