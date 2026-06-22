import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getTaxasFn, setTaxaGlobalFn } from '@/lib/api/admin-taxas.functions';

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

function Taxas() {
  const { data } = useQuery({ queryKey: ['admin-taxas'], queryFn: () => getTaxasFn() });
  const [ciP, setCiP] = useState(''); const [ciF, setCiF] = useState('');
  const [coP, setCoP] = useState(''); const [coF, setCoF] = useState('');

  useEffect(() => {
    if (!data) return;
    setCiP(String(data.global.cashIn.percentBps / 100)); setCiF(String(data.global.cashIn.fixedCents / 100));
    setCoP(String(data.global.cashOut.percentBps / 100)); setCoF(String(data.global.cashOut.fixedCents / 100));
  }, [data]);

  const salvar = useMutation({
    mutationFn: () => setTaxaGlobalFn({ data: {
      cashIn: { percentBps: Math.round(parseFloat(ciP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(ciF.replace(',', '.')) * 100) },
      cashOut: { percentBps: Math.round(parseFloat(coP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(coF.replace(',', '.')) * 100) },
      // Campos supplier (custo BSPay): UI dedicada vem na fase de margem (Task 0.5). Por ora preserva o valor atual.
      supplierCashIn: data?.global.supplierCashIn ?? { percentBps: 0, fixedCents: 0 },
      supplierCashOut: data?.global.supplierCashOut ?? { percentBps: 0, fixedCents: 0 },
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
        <button onClick={() => salvar.mutate()} disabled={salvar.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvar.isPending ? 'Salvando...' : 'Salvar taxas'}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Override por usuário fica na tela de cada usuário.</p>
    </div>
  );
}
