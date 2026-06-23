import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, Percent, Users, Clock, TrendingUp, Receipt, PiggyBank } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import { getAdminMetricsFn, getAdminBalanceFn } from '@/lib/api/admin.functions';
import { MetricCard } from '@/components/admin/MetricCard';

export const Route = createFileRoute('/admin/')({
  head: () => ({ meta: [{ title: 'Admin — Visão geral' }] }),
  component: AdminOverview,
});

type Periodo = 'hoje' | '7d' | '30d' | 'total';
const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

function AdminOverview() {
  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const { data: m } = useQuery({ queryKey: ['admin-metrics', periodo], queryFn: () => getAdminMetricsFn({ data: { periodo } }) });
  const { data: bal } = useQuery({ queryKey: ['admin-balance'], queryFn: () => getAdminBalanceFn() });

  const chart = m ? [
    { nome: 'Entradas', valor: m.entradasCents, cor: '#10b981' },
    { nome: 'Saques', valor: m.saquesCents, cor: '#ef4444' },
    { nome: 'Taxas', valor: m.receitaTaxasCents, cor: '#0ea5e9' },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Visão geral</h1>
        <div className="flex gap-1 rounded-xl border border-border p-1">
          {(['hoje', '7d', '30d', 'total'] as Periodo[]).map((p) => (
            <button key={p} onClick={() => setPeriodo(p)}
              className={periodo === p ? 'rounded-lg bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground' : 'rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted'}>
              {p === 'hoje' ? 'Hoje' : p === 'total' ? 'Total' : p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Saldo GGPix" value={brl(bal?.availableCents ?? 0)} icon={<Wallet className="h-4 w-4" />} />
        <MetricCard label="Entradas" value={brl(m?.entradasCents ?? 0)} variacaoPct={m?.variacao.entradasPct} icon={<ArrowDownToLine className="h-4 w-4" />} />
        <MetricCard label="Saques" value={brl(m?.saquesCents ?? 0)} variacaoPct={m?.variacao.saquesPct} icon={<ArrowUpFromLine className="h-4 w-4" />} />
        <MetricCard label="Receita de taxas" value={brl(m?.receitaTaxasCents ?? 0)} variacaoPct={m?.variacao.receitaTaxasPct} icon={<Percent className="h-4 w-4" />} />
        <MetricCard label="Custo BSPay" value={brl(m?.custoGatewayCents ?? 0)} icon={<Receipt className="h-4 w-4" />} />
        <MetricCard label="Margem real" value={brl(m?.margemRealCents ?? 0)} icon={<PiggyBank className="h-4 w-4" />} />
        <MetricCard label="Ticket médio" value={brl(m?.ticketMedioCents ?? 0)} icon={<TrendingUp className="h-4 w-4" />} />
        <MetricCard label="Média de depósito" value={brl(m?.mediaDepositoCents ?? 0)} icon={<ArrowDownToLine className="h-4 w-4" />} />
        <MetricCard label="Saldo na plataforma" value={brl(m?.saldoTotalPlataformaCents ?? 0)} icon={<Wallet className="h-4 w-4" />} />
        <MetricCard label="Retenção média" value={`${(m?.retencaoMediaDias ?? 0).toFixed(1)} dias`} icon={<Clock className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-3 text-sm font-semibold text-foreground">Entradas × Saques × Taxas</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <XAxis dataKey="nome" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => brl(Number(v))} width={80} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => brl(Number(v))} />
                <Bar dataKey="valor" radius={[6, 6, 0, 0]}>
                  {chart.map((c) => <Cell key={c.nome} fill={c.cor} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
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
