import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  detalheUsuarioFn, suspenderUsuarioFn, reativarUsuarioFn, ajustarLimiteFn, revisarKycFn, montarDossieFn,
} from '@/lib/api/admin-usuarios.functions';
import { dossiePdf } from '@/lib/admin/dossie-pdf';

export const Route = createFileRoute('/admin/usuarios/$userId')({
  head: () => ({ meta: [{ title: 'Admin — Usuário' }] }),
  component: DetalheUsuario,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

function DetalheUsuario() {
  const { userId } = Route.useParams();
  const qc = useQueryClient();
  const { data: u } = useQuery({ queryKey: ['admin-usuario', userId], queryFn: () => detalheUsuarioFn({ data: { userId } }) });
  const inval = () => qc.invalidateQueries({ queryKey: ['admin-usuario', userId] });

  const suspender = useMutation({ mutationFn: () => suspenderUsuarioFn({ data: { userId } }), onSuccess: () => { toast.success('Suspenso'); inval(); } });
  const reativar = useMutation({ mutationFn: () => reativarUsuarioFn({ data: { userId } }), onSuccess: () => { toast.success('Reativado'); inval(); } });
  const aprovarKyc = useMutation({ mutationFn: () => revisarKycFn({ data: { userId, decisao: 'approved' } }), onSuccess: () => { toast.success('KYC aprovado'); inval(); } });
  const rejeitarKyc = useMutation({ mutationFn: () => revisarKycFn({ data: { userId, decisao: 'rejected' } }), onSuccess: () => { toast.success('KYC rejeitado'); inval(); } });
  const limite = useMutation({
    mutationFn: (cents: number) => ajustarLimiteFn({ data: { userId, cents } }),
    onSuccess: () => { toast.success('Limite atualizado'); inval(); },
  });

  const exportarJson = async () => {
    const d = await montarDossieFn({ data: { userId } });
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `dossie-${userId}.json`; a.click();
  };
  const exportarPdf = async () => {
    const d = await montarDossieFn({ data: { userId } });
    if (d) dossiePdf(d);
  };

  if (!u) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-foreground">{u.fullName ?? u.username ?? u.email}</h1>
        <p className="text-sm text-muted-foreground">{u.email} · CPF {u.cpf}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Saldo</p><p className="text-lg font-bold">{brl(u.saldoDisponivelCents)}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Status</p><p className="text-lg font-bold">{u.status}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">KYC</p><p className="text-lg font-bold">{u.kycStatus}</p></div>
      </div>

      <div className="flex flex-wrap gap-2">
        {u.status === 'active'
          ? <button onClick={() => suspender.mutate()} className="rounded-xl border border-destructive px-4 py-2 text-sm font-medium text-destructive">Suspender</button>
          : <button onClick={() => reativar.mutate()} className="rounded-xl border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-600">Reativar</button>}
        <button onClick={() => aprovarKyc.mutate()} className="rounded-xl border border-border px-4 py-2 text-sm">Aprovar KYC</button>
        <button onClick={() => rejeitarKyc.mutate()} className="rounded-xl border border-border px-4 py-2 text-sm">Rejeitar KYC</button>
        <button onClick={() => { const v = prompt('Novo limite diário (R$):', String(u.dailyLimitCents / 100)); if (v) limite.mutate(Math.round(parseFloat(v.replace(',', '.')) * 100)); }} className="rounded-xl border border-border px-4 py-2 text-sm">Ajustar limite ({brl(u.dailyLimitCents)})</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={exportarPdf} className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground">Exportar dossiê (PDF)</button>
        <button onClick={exportarJson} className="rounded-xl border border-border px-4 py-2 text-sm font-medium">Exportar dossiê (JSON)</button>
      </div>
    </div>
  );
}
