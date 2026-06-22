import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getTaxasFn, setTaxaGlobalFn, sugerirTaxaFornecedorFn } from '@/lib/api/admin-taxas.functions';

export const Route = createFileRoute('/admin/taxas')({
  head: () => ({ meta: [{ title: 'Admin — Taxas' }] }),
  component: Taxas,
});

function Campo({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm">{label}
      <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
    </label>
  );
}

function Sugestao({ percentBps, onUsar }: { percentBps: number; onUsar: () => void }) {
  return (
    <button type="button" onClick={onUsar} className="mt-1 text-xs font-medium text-primary hover:underline">
      BSPay sugere: {percentBps / 100}% — usar
    </button>
  );
}

function Taxas() {
  const { data } = useQuery({ queryKey: ['admin-taxas'], queryFn: () => getTaxasFn() });
  const { data: sugestao } = useQuery({ queryKey: ['admin-taxas-sugestao'], queryFn: () => sugerirTaxaFornecedorFn() });
  const [ciP, setCiP] = useState(''); const [ciF, setCiF] = useState('');
  const [coP, setCoP] = useState(''); const [coF, setCoF] = useState('');
  const [sciP, setSciP] = useState(''); const [sciF, setSciF] = useState('');
  const [scoP, setScoP] = useState(''); const [scoF, setScoF] = useState('');

  useEffect(() => {
    if (!data) return;
    setCiP(String(data.global.cashIn.percentBps / 100)); setCiF(String(data.global.cashIn.fixedCents / 100));
    setCoP(String(data.global.cashOut.percentBps / 100)); setCoF(String(data.global.cashOut.fixedCents / 100));
    setSciP(String(data.global.supplierCashIn.percentBps / 100)); setSciF(String(data.global.supplierCashIn.fixedCents / 100));
    setScoP(String(data.global.supplierCashOut.percentBps / 100)); setScoF(String(data.global.supplierCashOut.fixedCents / 100));
  }, [data]);

  const salvar = useMutation({
    mutationFn: () => setTaxaGlobalFn({ data: {
      cashIn: { percentBps: Math.round(parseFloat(ciP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(ciF.replace(',', '.')) * 100) },
      cashOut: { percentBps: Math.round(parseFloat(coP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(coF.replace(',', '.')) * 100) },
      supplierCashIn: { percentBps: Math.round(parseFloat(sciP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(sciF.replace(',', '.')) * 100) },
      supplierCashOut: { percentBps: Math.round(parseFloat(scoP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(scoF.replace(',', '.')) * 100) },
    } }),
    onSuccess: () => toast.success('Taxas atualizadas'),
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  return (
    <div className="max-w-lg space-y-5">
      <h1 className="text-xl font-bold text-foreground">Taxas globais</h1>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">Recebimento (cash-in)</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Percentual (%)" value={ciP} onChange={setCiP} />
          <Campo label="Fixo (R$)" value={ciF} onChange={setCiF} />
        </div>
        <p className="text-sm font-semibold text-foreground">Envio (cash-out)</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Percentual (%)" value={coP} onChange={setCoP} />
          <Campo label="Fixo (R$)" value={coF} onChange={setCoF} />
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">Custo do fornecedor (BSPay)</p>
        <p className="text-sm font-semibold text-foreground">Recebimento (cash-in)</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Campo label="Percentual (%)" value={sciP} onChange={setSciP} />
            {sugestao && <Sugestao percentBps={sugestao.cashInPercentBps} onUsar={() => setSciP(String(sugestao.cashInPercentBps / 100))} />}
          </div>
          <Campo label="Fixo (R$)" value={sciF} onChange={setSciF} />
        </div>
        <p className="text-sm font-semibold text-foreground">Envio (cash-out)</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Campo label="Percentual (%)" value={scoP} onChange={setScoP} />
            {sugestao && <Sugestao percentBps={sugestao.cashOutPercentBps} onUsar={() => setScoP(String(sugestao.cashOutPercentBps / 100))} />}
          </div>
          <Campo label="Fixo (R$)" value={scoF} onChange={setScoF} />
        </div>
        <p className="text-xs text-muted-foreground">O valor salvo é o que vale no cálculo da margem.</p>
      </div>

      <button onClick={() => salvar.mutate()} disabled={salvar.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
        {salvar.isPending ? 'Salvando...' : 'Salvar taxas'}
      </button>
      <p className="text-xs text-muted-foreground">Override por usuário fica na tela de cada usuário.</p>
    </div>
  );
}
