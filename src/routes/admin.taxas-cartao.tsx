import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getCardFeeConfigFn, setCardFeeConfigFn } from '@/lib/api/admin-card-fee.functions';

export const Route = createFileRoute('/admin/taxas-cartao')({
  head: () => ({ meta: [{ title: 'Admin — Taxas Cartão' }] }),
  component: TaxasCartao,
});

const TIER_LABEL: Record<string, string> = {
  a_vista: 'À vista (1x)', p2_6: '2 a 6x', p7_12: '7 a 12x', p13_21: '13 a 21x',
};

function parseNum(v: string): number { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : 0; }

function TaxasCartao() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-card-fee'], queryFn: () => getCardFeeConfigFn() });

  const [costs, setCosts] = useState<Record<string, { p: string; f: string }>>({});
  const [marginP, setMarginP] = useState(''); const [marginF, setMarginF] = useState('');
  const [holdDays, setHoldDays] = useState(''); const [minAmount, setMinAmount] = useState('');

  useEffect(() => {
    if (!data) return;
    const c: Record<string, { p: string; f: string }> = {};
    for (const t of data.tiers) c[t.id] = { p: String(t.costPercentBps / 100), f: String(t.costFixedCents / 100) };
    setCosts(c);
    setMarginP(String(data.marginPercentBps / 100)); setMarginF(String(data.marginFixedCents / 100));
    setHoldDays(String(data.holdDays)); setMinAmount(String(data.minAmountCents / 100));
  }, [data]);

  const salvar = useMutation({
    mutationFn: () => setCardFeeConfigFn({ data: {
      tiers: (data?.tiers ?? []).map(t => ({
        id: t.id as 'a_vista' | 'p2_6' | 'p7_12' | 'p13_21',
        costPercentBps: Math.round(parseNum(costs[t.id]?.p ?? '0') * 100),
        costFixedCents: Math.round(parseNum(costs[t.id]?.f ?? '0') * 100),
      })),
      marginPercentBps: Math.round(parseNum(marginP) * 100),
      marginFixedCents: Math.round(parseNum(marginF) * 100),
      holdDays: Math.round(parseNum(holdDays)),
      minAmountCents: Math.round(parseNum(minAmount) * 100),
    } }),
    onSuccess: () => { toast.success('Taxas de cartão atualizadas.'); qc.invalidateQueries({ queryKey: ['admin-card-fee'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Não foi possível salvar.'),
  });

  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Carregando…</p>;

  const inputCls = 'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm';

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-xl font-bold text-foreground">Taxas de Cartão</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Custo por faixa de parcela (Asaas). O valor cobrado do vendedor é o custo + a margem global.
        </p>
      </div>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-base font-semibold text-foreground">Custo por faixa (Asaas)</p>
        {data.tiers.map((t) => {
          const p = parseNum(costs[t.id]?.p ?? '0'), f = parseNum(costs[t.id]?.f ?? '0');
          const cobradoP = p + parseNum(marginP), cobradoF = f + parseNum(marginF);
          return (
            <div key={t.id} className="grid grid-cols-[1fr_1fr_1fr] items-end gap-3">
              <label className="block text-sm">{TIER_LABEL[t.id]} — custo %
                <input value={costs[t.id]?.p ?? ''} onChange={(e) => setCosts(c => ({ ...c, [t.id]: { ...c[t.id], p: e.target.value } }))} inputMode="decimal" className={inputCls} />
              </label>
              <label className="block text-sm">custo fixo R$
                <input value={costs[t.id]?.f ?? ''} onChange={(e) => setCosts(c => ({ ...c, [t.id]: { ...c[t.id], f: e.target.value } }))} inputMode="decimal" className={inputCls} />
              </label>
              <p className="text-xs text-muted-foreground pb-2">cobrado: {cobradoP.toFixed(2)}% + R$ {cobradoF.toFixed(2)}</p>
            </div>
          );
        })}
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-base font-semibold text-foreground">Margem e liquidação</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Margem % (soma no custo)<input value={marginP} onChange={(e) => setMarginP(e.target.value)} inputMode="decimal" className={inputCls} /></label>
          <label className="block text-sm">Margem fixa R$<input value={marginF} onChange={(e) => setMarginF(e.target.value)} inputMode="decimal" className={inputCls} /></label>
          <label className="block text-sm">Dias de saldo pendente<input value={holdDays} onChange={(e) => setHoldDays(e.target.value)} inputMode="numeric" className={inputCls} /></label>
          <label className="block text-sm">Valor mínimo R$<input value={minAmount} onChange={(e) => setMinAmount(e.target.value)} inputMode="decimal" className={inputCls} /></label>
        </div>
      </section>

      <button onClick={() => salvar.mutate()} disabled={salvar.isPending}
        className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
        {salvar.isPending ? 'Salvando…' : 'Salvar taxas de cartão'}
      </button>
    </div>
  );
}
