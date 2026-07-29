import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getTaxasFn, setTaxaGlobalFn, setWalletFeeConfigFn, getTempPixKeyFeeScheduleFn, setTempPixKeyFeeScheduleFn, getEfiPixKeyFeeScheduleFn, setEfiPixKeyFeeScheduleFn } from '@/lib/api/admin-taxas.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import type { FeeConfig, FeeSchedule } from '@/domain/fee/fee-config';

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

function useFeeFields(cfg: FeeConfig | null | undefined) {
  const [ciP, setCiP] = useState(''); const [ciF, setCiF] = useState('');
  const [coP, setCoP] = useState(''); const [coF, setCoF] = useState('');
  const [sciP, setSciP] = useState(''); const [sciF, setSciF] = useState('');
  const [scoP, setScoP] = useState(''); const [scoF, setScoF] = useState('');

  useEffect(() => {
    if (!cfg) return;
    setCiP(String(cfg.cashIn.percentBps / 100)); setCiF(String(cfg.cashIn.fixedCents / 100));
    setCoP(String(cfg.cashOut.percentBps / 100)); setCoF(String(cfg.cashOut.fixedCents / 100));
    setSciP(String(cfg.supplierCashIn.percentBps / 100)); setSciF(String(cfg.supplierCashIn.fixedCents / 100));
    setScoP(String(cfg.supplierCashOut.percentBps / 100)); setScoF(String(cfg.supplierCashOut.fixedCents / 100));
  }, [cfg]);

  const toConfig = (): FeeConfig => ({
    cashIn: { percentBps: Math.round(parseFloat(ciP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(ciF.replace(',', '.')) * 100) },
    cashOut: { percentBps: Math.round(parseFloat(coP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(coF.replace(',', '.')) * 100) },
    supplierCashIn: { percentBps: Math.round(parseFloat(sciP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(sciF.replace(',', '.')) * 100) },
    supplierCashOut: { percentBps: Math.round(parseFloat(scoP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(scoF.replace(',', '.')) * 100) },
  });

  return { ciP, setCiP, ciF, setCiF, coP, setCoP, coF, setCoF, sciP, setSciP, sciF, setSciF, scoP, setScoP, scoF, setScoF, toConfig };
}

function FeeSection({ title, fields }: { title: string; fields: ReturnType<typeof useFeeFields> }) {
  const { ciP, setCiP, ciF, setCiF, coP, setCoP, coF, setCoF, sciP, setSciP, sciF, setSciF, scoP, setScoP, scoF, setScoF } = fields;
  return (
    <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <p className="text-base font-semibold text-foreground">{title}</p>
      <p className="text-sm font-medium text-foreground">Recebimento (cash-in)</p>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Percentual (%)" value={ciP} onChange={setCiP} />
        <Campo label="Fixo (R$)" value={ciF} onChange={setCiF} />
      </div>
      <p className="text-sm font-medium text-foreground">Envio (cash-out)</p>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Percentual (%)" value={coP} onChange={setCoP} />
        <Campo label="Fixo (R$)" value={coF} onChange={setCoF} />
      </div>
      <p className="text-sm font-medium text-foreground">Custo do fornecedor — Recebimento</p>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Percentual (%)" value={sciP} onChange={setSciP} />
        <Campo label="Fixo (R$)" value={sciF} onChange={setSciF} />
      </div>
      <p className="text-sm font-medium text-foreground">Custo do fornecedor — Envio</p>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Percentual (%)" value={scoP} onChange={setScoP} />
        <Campo label="Fixo (R$)" value={scoF} onChange={setScoF} />
      </div>
    </div>
  );
}

function useScheduleFields(schedule: FeeSchedule | null | undefined) {
  const [p, setP] = useState(''); const [f, setF] = useState('');

  useEffect(() => {
    if (!schedule) return;
    setP(String(schedule.percentBps / 100)); setF(String(schedule.fixedCents / 100));
  }, [schedule]);

  const toSchedule = (): FeeSchedule => ({
    percentBps: Math.round(parseFloat(p.replace(',', '.')) * 100),
    fixedCents: Math.round(parseFloat(f.replace(',', '.')) * 100),
  });

  return { p, setP, f, setF, toSchedule };
}

function Taxas() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-taxas'], queryFn: () => getTaxasFn() });
  const { data: tempPixKeySchedule } = useQuery({ queryKey: ['admin-taxas-temp-pix-key'], queryFn: () => getTempPixKeyFeeScheduleFn() });
  const { data: efiPixKeySchedule } = useQuery({ queryKey: ['admin-taxas-efi-pix-key'], queryFn: () => getEfiPixKeyFeeScheduleFn() });

  const globalFields = useFeeFields(data?.global);
  const onlyupFields = useFeeFields(data?.wallets?.onlyup ?? data?.global);
  const ggpixFields = useFeeFields(data?.wallets?.ggpix ?? data?.global);
  const asaasFields = useFeeFields(data?.wallets?.asaas ?? data?.global);
  const tempPixKeyFields = useScheduleFields(tempPixKeySchedule);
  const efiPixKeyFields = useScheduleFields(efiPixKeySchedule);

  const salvarGlobal = useMutation({
    mutationFn: () => setTaxaGlobalFn({ data: globalFields.toConfig() }),
    onSuccess: () => { toast.success('Taxas globais atualizadas'); qc.invalidateQueries({ queryKey: ['admin-taxas'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  const salvarOnlyup = useMutation({
    mutationFn: () => setWalletFeeConfigFn({ data: { wallet: 'onlyup', ...onlyupFields.toConfig() } }),
    onSuccess: () => { toast.success('Taxas PIX Principal atualizadas'); qc.invalidateQueries({ queryKey: ['admin-taxas'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  const salvarGgpix = useMutation({
    mutationFn: () => setWalletFeeConfigFn({ data: { wallet: 'ggpix', ...ggpixFields.toConfig() } }),
    onSuccess: () => { toast.success('Taxas PIX Plus atualizadas'); qc.invalidateQueries({ queryKey: ['admin-taxas'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  const salvarAsaas = useMutation({
    mutationFn: () => setWalletFeeConfigFn({ data: { wallet: 'asaas', ...asaasFields.toConfig() } }),
    onSuccess: () => { toast.success('Taxas Asaas atualizadas'); qc.invalidateQueries({ queryKey: ['admin-taxas'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  const salvarTempPixKey = useMutation({
    mutationFn: () => setTempPixKeyFeeScheduleFn({ data: tempPixKeyFields.toSchedule() }),
    onSuccess: () => { toast.success('Taxa da Chave Pix Temporária atualizada'); qc.invalidateQueries({ queryKey: ['admin-taxas-temp-pix-key'] }); },
  });
  const salvarEfiPixKey = useMutation({
    mutationFn: () => setEfiPixKeyFeeScheduleFn({ data: efiPixKeyFields.toSchedule() }),
    onSuccess: () => { toast.success('Taxa da Chave Pix Temporária (Efí) atualizada'); qc.invalidateQueries({ queryKey: ['admin-taxas-efi-pix-key'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  return (
    <div className="max-w-lg space-y-8">
      <PageHeader title="Taxas" subtitle="Configuração global de taxas de entrada/saída por carteira." />

      {/* Global */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Taxas globais (fallback)</h2>
        <FeeSection title="Taxas padrão" fields={globalFields} />
        <button onClick={() => salvarGlobal.mutate()} disabled={salvarGlobal.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvarGlobal.isPending ? 'Salvando...' : 'Salvar taxas globais'}
        </button>
        <p className="text-xs text-muted-foreground">Aplicadas quando a carteira não tem configuração específica.</p>
      </section>

      {/* PIX Principal */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Taxas — PIX Principal</h2>
        <FeeSection title="PIX Principal" fields={onlyupFields} />
        <button onClick={() => salvarOnlyup.mutate()} disabled={salvarOnlyup.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvarOnlyup.isPending ? 'Salvando...' : 'Salvar taxas PIX Principal'}
        </button>
        <p className="text-xs text-muted-foreground">Mínimo de cobrança: R$ 1,00.</p>
      </section>

      {/* PIX Plus */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Taxas — PIX Plus</h2>
        <FeeSection title="PIX Plus" fields={ggpixFields} />
        <button onClick={() => salvarGgpix.mutate()} disabled={salvarGgpix.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvarGgpix.isPending ? 'Salvando...' : 'Salvar taxas PIX Plus'}
        </button>
        <p className="text-xs text-muted-foreground">Mínimo de cobrança: R$ 5,00.</p>
      </section>

      {/* Asaas */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Taxas — Asaas</h2>
        <FeeSection title="Asaas" fields={asaasFields} />
        <button onClick={() => salvarAsaas.mutate()} disabled={salvarAsaas.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvarAsaas.isPending ? 'Salvando...' : 'Salvar taxas Asaas'}
        </button>
        <p className="text-xs text-muted-foreground">Mínimo de cobrança: R$ 5,00.</p>
      </section>

      {/* Chave Pix Temporária */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Taxas — Chave Pix Temporária</h2>
        <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
          <p className="text-base font-semibold text-foreground">Chave Pix Temporária</p>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Percentual (%)" value={tempPixKeyFields.p} onChange={tempPixKeyFields.setP} />
            <Campo label="Fixo (R$)" value={tempPixKeyFields.f} onChange={tempPixKeyFields.setF} />
          </div>
        </div>
        <button onClick={() => salvarTempPixKey.mutate()} disabled={salvarTempPixKey.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvarTempPixKey.isPending ? 'Salvando...' : 'Salvar taxa da Chave Pix Temporária'}
        </button>
        <p className="text-xs text-muted-foreground">Tarifa cobrada do usuário sobre o valor recebido na chave temporária. Custo real da Asaas é absorvido pela LaranjaPay como margem — configure acima do custo esperado.</p>
      </section>

      {/* Chave Pix Temporária — Efí */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Taxas — Chave Pix Temporária (Efí)</h2>
        <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
          <p className="text-base font-semibold text-foreground">Chave Pix Temporária (Efí)</p>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Percentual (%)" value={efiPixKeyFields.p} onChange={efiPixKeyFields.setP} />
            <Campo label="Fixo (R$)" value={efiPixKeyFields.f} onChange={efiPixKeyFields.setF} />
          </div>
        </div>
        <button onClick={() => salvarEfiPixKey.mutate()} disabled={salvarEfiPixKey.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvarEfiPixKey.isPending ? 'Salvando...' : 'Salvar taxa da Chave Pix Temporária (Efí)'}
        </button>
        <p className="text-xs text-muted-foreground">Tarifa cobrada do usuário sobre o valor recebido na chave temporária da Efí. Sistema paralelo ao da Asaas — tarifa própria e independente.</p>
      </section>

      <p className="text-xs text-muted-foreground">Override por usuário fica na tela de cada usuário.</p>
    </div>
  );
}
