import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, Percent, Users, Clock, TrendingUp, Receipt, PiggyBank } from 'lucide-react';
import { getAdminMetricsFn, getAdminBalanceFn } from '@/lib/api/admin.functions';
import { getAdminSeriesFn } from '@/lib/api/admin-metrics-series.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { StatCard } from '@/components/ui-pro/StatCard';
import { TrendChart, formatTrendDate } from '@/components/ui-pro/TrendChart';

export const Route = createFileRoute('/admin/')({
  head: () => ({ meta: [{ title: 'Admin — Visão geral' }] }),
  component: AdminOverview,
});

type Periodo = 'hoje' | '7d' | '30d' | 'total';
const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const delta = (pct: number | null) => pct === null ? undefined : { value: `${Math.abs(pct).toFixed(1)}%`, direction: (pct >= 0 ? 'up' : 'down') as 'up' | 'down' };

function AdminOverview() {
  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const { data: m } = useQuery({ queryKey: ['admin-metrics', periodo], queryFn: () => getAdminMetricsFn({ data: { periodo } }) });
  const { data: bal } = useQuery({ queryKey: ['admin-balance'], queryFn: () => getAdminBalanceFn() });
  const { data: serie } = useQuery({ queryKey: ['admin-serie', periodo], queryFn: () => getAdminSeriesFn({ data: { periodo } }) });

  const trendData = (serie ?? []).map((p) => ({ date: p.data, value: p.entradasCents / 100 }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visão geral"
        subtitle="Métricas consolidadas da plataforma."
        actions={
          <div className="flex gap-1 rounded-xl border border-border p-1">
            {(['hoje', '7d', '30d', 'total'] as Periodo[]).map((p) => (
              <button key={p} onClick={() => setPeriodo(p)}
                className={periodo === p ? 'rounded-lg bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground' : 'rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted'}>
                {p === 'hoje' ? 'Hoje' : p === 'total' ? 'Total' : p}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Saldo GGPix" value={brl(bal?.availableCents ?? 0)} icon={Wallet} />
        <StatCard label="Entradas" value={brl(m?.entradasCents ?? 0)} delta={delta(m?.variacao.entradasPct ?? null)} icon={ArrowDownToLine} />
        <StatCard label="Saques" value={brl(m?.saquesCents ?? 0)} delta={delta(m?.variacao.saquesPct ?? null)} icon={ArrowUpFromLine} />
        <StatCard label="Receita de taxas" value={brl(m?.receitaTaxasCents ?? 0)} delta={delta(m?.variacao.receitaTaxasPct ?? null)} icon={Percent} />
        <StatCard label="Custo BSPay" value={brl(m?.custoGatewayCents ?? 0)} icon={Receipt} />
        <StatCard label="Margem real" value={brl(m?.margemRealCents ?? 0)} icon={PiggyBank} />
        <StatCard label="Ticket médio" value={brl(m?.ticketMedioCents ?? 0)} icon={TrendingUp} />
        <StatCard label="Retenção média" value={`${(m?.retencaoMediaDias ?? 0).toFixed(1)} dias`} icon={Clock} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-3xl border border-border bg-card p-5">
          <p className="mb-3 text-sm font-semibold text-foreground">Entradas — {periodo === 'total' ? 'histórico' : periodo}</p>
          <TrendChart data={trendData} valueFormatter={(v) => brl(v * 100)} dateFormatter={formatTrendDate} label="Entradas" height={260} />
        </div>
        <div className="rounded-3xl border border-border bg-card p-5">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground"><Users className="h-4 w-4" /> Usuários</p>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between"><span className="text-muted-foreground">Total</span><b>{m?.usuarios.total ?? 0}</b></li>
            <li className="flex justify-between"><span className="text-muted-foreground">Ativos</span><b>{m?.usuarios.ativos ?? 0}</b></li>
            <li className="flex justify-between"><span className="text-muted-foreground">KYC pendente</span><b>{m?.usuarios.kycPendente ?? 0}</b></li>
          </ul>
        </div>
      </div>
    </div>
  );
}
