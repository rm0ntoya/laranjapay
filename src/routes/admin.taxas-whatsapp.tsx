import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getWhatsappFeeConfigFn, setWhatsappFeeConfigFn } from '@/lib/api/admin-whatsapp-fee.functions';
import { aplicarFeeWhatsapp } from '@/services/whatsapp-fee';

export const Route = createFileRoute('/admin/taxas-whatsapp')({
  head: () => ({ meta: [{ title: 'Admin — Taxas WhatsApp' }] }),
  component: TaxasWhatsapp,
});

type CfgFields = {
  platformP: string; platformF: string;
  ownP: string; ownF: string;
};

function Campo({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm">{label}
      <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
    </label>
  );
}

function parseNum(v: string): number {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function TaxasWhatsapp() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-whatsapp-fee'], queryFn: () => getWhatsappFeeConfigFn() });

  const [fields, setFields] = useState<CfgFields>({ platformP: '', platformF: '', ownP: '', ownF: '' });

  useEffect(() => {
    if (!data) return;
    setFields({
      platformP: String(data.platformNumberPercentBps / 100),
      platformF: String(data.platformNumberFixedCents / 100),
      ownP: String(data.ownNumberPercentBps / 100),
      ownF: String(data.ownNumberFixedCents / 100),
    });
  }, [data]);

  const parsed = useMemo(() => ({
    platformNumberPercentBps: Math.round(parseNum(fields.platformP) * 100),
    platformNumberFixedCents: Math.round(parseNum(fields.platformF) * 100),
    ownNumberPercentBps: Math.round(parseNum(fields.ownP) * 100),
    ownNumberFixedCents: Math.round(parseNum(fields.ownF) * 100),
  }), [fields]);

  const previewCents = 10000; // R$ 100,00
  const platformExtra = aplicarFeeWhatsapp(previewCents, { ...parsed, id: 'global', updatedAt: new Date() }, false);
  const ownExtra = aplicarFeeWhatsapp(previewCents, { ...parsed, id: 'global', updatedAt: new Date() }, true);

  const salvar = useMutation({
    mutationFn: () => setWhatsappFeeConfigFn({ data: parsed }),
    onSuccess: () => {
      toast.success('Taxas de WhatsApp atualizadas.');
      qc.invalidateQueries({ queryKey: ['admin-whatsapp-fee'] });
    },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Não foi possível salvar.'),
  });

  return (
    <div className="max-w-lg space-y-8">
      <div>
        <h1 className="text-xl font-bold text-foreground">Taxas de WhatsApp</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Taxa adicional cobrada por cima da taxa normal quando a cobrança é enviada por WhatsApp,
          conforme o número usado no envio (número da plataforma ou número próprio do usuário — BYON).
        </p>
      </div>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-base font-semibold text-foreground">Número da plataforma</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Percentual (%)" value={fields.platformP} onChange={(v) => setFields((f) => ({ ...f, platformP: v }))} />
          <Campo label="Fixo (R$)" value={fields.platformF} onChange={(v) => setFields((f) => ({ ...f, platformF: v }))} />
        </div>
        <p className="text-sm text-muted-foreground">
          Cobrança de R$ 100,00 → taxa extra de {(platformExtra / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-base font-semibold text-foreground">Número próprio (BYON)</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Percentual (%)" value={fields.ownP} onChange={(v) => setFields((f) => ({ ...f, ownP: v }))} />
          <Campo label="Fixo (R$)" value={fields.ownF} onChange={(v) => setFields((f) => ({ ...f, ownF: v }))} />
        </div>
        <p className="text-sm text-muted-foreground">
          Cobrança de R$ 100,00 → taxa extra de {(ownExtra / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
        </p>
      </section>

      <button
        onClick={() => salvar.mutate()}
        disabled={isLoading || salvar.isPending}
        className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {salvar.isPending ? 'Salvando...' : 'Salvar taxas de WhatsApp'}
      </button>
    </div>
  );
}
