import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, UserSearch } from 'lucide-react';
import type { WalletId } from '@/lib/payments/types';
import {
  detalheUsuarioFn, suspenderUsuarioFn, reativarUsuarioFn, ajustarLimiteFn, revisarKycFn, montarDossieFn, creditarSaldoFn,
} from '@/lib/api/admin-usuarios.functions';
import { getUserFeesFn, setUserFeesFn, clearUserFeesFn } from '@/lib/api/admin-taxas.functions';
import { setPartnerEnabledFn } from '@/lib/api/partner.functions';
import { listarTransacoesAdminFn, consultarPagadorFn } from '@/lib/api/admin-transacoes.functions';
import { dossiePdf } from '@/lib/admin/dossie-pdf';
import { PageHeader } from '@/components/ui-pro/PageHeader';

export const Route = createFileRoute('/admin/usuarios/$userId')({
  head: () => ({ meta: [{ title: 'Admin — Usuário' }] }),
  component: DetalheUsuario,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);
const fmtDate = (d: string | Date) => new Date(d).toLocaleString('pt-BR');

const ESTADO_LABEL: Record<string, string> = {
  pending_payment: 'Aguardando pagamento', processing: 'Processando', confirmed: 'Confirmada',
  completed: 'Concluída', failed: 'Falhou', rejected: 'Rejeitada', expired: 'Expirada',
};
const ESTADO_COLOR: Record<string, string> = {
  pending_payment: 'text-warning', processing: 'text-muted-foreground', confirmed: 'text-success',
  completed: 'text-success', failed: 'text-destructive', rejected: 'text-destructive', expired: 'text-muted-foreground',
};

function LinhaTransacao({ tx }: { tx: { id: string; direcao: string; estado: string; valorBaseCents: number; provider: string; contraparte: string | null; providerRef: string | null; createdAt: string | Date } }) {
  const [aberto, setAberto] = useState(false);
  const pagador = useMutation({ mutationFn: () => consultarPagadorFn({ data: { id: tx.id } }) });

  return (
    <div className="border-b border-border last:border-0">
      <button onClick={() => setAberto((v) => !v)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted/40">
        <span className="w-28 shrink-0">{tx.direcao === 'cash_in' ? 'Recebimento' : 'Envio'}</span>
        <span className="flex-1 font-medium tabular-nums">{brl(tx.valorBaseCents)}</span>
        <span className={`w-36 shrink-0 font-medium ${ESTADO_COLOR[tx.estado] ?? ''}`}>{ESTADO_LABEL[tx.estado] ?? tx.estado}</span>
        <span className="w-20 shrink-0 text-muted-foreground">{tx.provider}</span>
        <span className="w-40 shrink-0 text-right text-muted-foreground">{fmtDate(tx.createdAt)}</span>
      </button>
      {aberto && (
        <div className="space-y-2 border-t border-border bg-muted/20 px-4 py-3 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Contraparte (registrada)</span><span>{tx.contraparte ?? '—'}</span></div>
          {tx.providerRef && (
            <div>
              <button onClick={() => pagador.mutate()} disabled={pagador.isPending} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-60">
                <UserSearch className="h-3.5 w-3.5" /> {pagador.isPending ? 'Consultando…' : 'Ver quem pagou (consulta ao provedor)'}
              </button>
              {pagador.data && (
                <div className="mt-2 rounded-lg border border-border bg-card p-2.5 text-xs">
                  <div className="flex justify-between"><span className="text-muted-foreground">Nome</span><span className="font-medium">{pagador.data.counterparty?.name ?? '—'}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Documento</span><span className="font-medium">{pagador.data.counterparty?.document ?? '—'}</span></div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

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
  const partner = useMutation({
    mutationFn: (enabled: boolean) => setPartnerEnabledFn({ data: { userId, enabled } }),
    onSuccess: () => { toast.success('Modo parceiro atualizado'); inval(); },
  });
  const creditarSaldo = useMutation({
    mutationFn: (p: { wallet: 'onlyup' | 'ggpix'; cents: number; motivo: string }) => creditarSaldoFn({ data: { userId, ...p } }),
    onSuccess: () => { toast.success('Saldo creditado'); inval(); },
    onError: () => toast.error('Não foi possível creditar o saldo.'),
  });

  const [feeWallet, setFeeWallet] = useState<WalletId>('onlyup');
  const { data: uf } = useQuery({ queryKey: ['admin-userfees', userId, feeWallet], queryFn: () => getUserFeesFn({ data: { userId, wallet: feeWallet } }) });
  const salvarFee = useMutation({
    mutationFn: (p: { cashInPercentBps?: number | null; cashInFixedCents?: number | null; cashOutPercentBps?: number | null; cashOutFixedCents?: number | null }) =>
      setUserFeesFn({ data: { userId, wallet: feeWallet, ...p } }),
    onSuccess: () => { toast.success('Taxa do usuário atualizada'); qc.invalidateQueries({ queryKey: ['admin-userfees', userId, feeWallet] }); },
  });
  const limparFee = useMutation({
    mutationFn: () => clearUserFeesFn({ data: { userId, wallet: feeWallet } }),
    onSuccess: () => { toast.success('Override removido'); qc.invalidateQueries({ queryKey: ['admin-userfees', userId, feeWallet] }); },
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

  const [txPage, setTxPage] = useState(0);
  const TX_LIMIT = 15;
  const { data: txs } = useQuery({
    queryKey: ['admin-usuario-tx', userId, txPage],
    queryFn: () => listarTransacoesAdminFn({ data: { userId, limit: TX_LIMIT, offset: txPage * TX_LIMIT } }),
  });

  if (!u) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-5">
      <PageHeader
        title={u.fullName ?? u.username ?? u.email}
        subtitle={`${u.email} · CPF ${u.cpf}`}
        actions={
          <>
            <Link to="/admin/usuarios" className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </Link>
            {u.status === 'active'
              ? <button onClick={() => suspender.mutate()} className="rounded-xl border border-destructive px-4 py-2 text-sm font-medium text-destructive">Suspender</button>
              : <button onClick={() => reativar.mutate()} className="rounded-xl border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-600">Reativar</button>}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-3xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Saldo disponível</p><p className="text-lg font-bold">{brl(u.saldoDisponivelCents)}</p></div>
        <div className="rounded-3xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">A liberar</p><p className="text-lg font-bold">{brl(u.saldoALiberarCents)}</p></div>
        <div className="rounded-3xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Status</p><p className="text-lg font-bold">{u.status}</p></div>
        <div className="rounded-3xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">KYC</p><p className="text-lg font-bold">{u.kycStatus}</p></div>
      </div>

      <div className="rounded-3xl border border-border bg-card p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-semibold text-foreground">Saldo total</p>
          <p className="text-xl font-bold">{brl(u.saldoTotalCents)}</p>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">A conta é única (não há saldo separado por carteira) — abaixo, o quanto foi movimentado (líquido, confirmado/concluído) em cada carteira/provedor.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          {Object.entries(u.movimentadoPorCarteira).length === 0 && <span className="text-sm text-muted-foreground">Sem movimentação ainda.</span>}
          {Object.entries(u.movimentadoPorCarteira).map(([carteira, cents]) => (
            <div key={carteira} className="rounded-xl border border-border bg-muted/30 px-3 py-2">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{carteira}</p>
              <p className="text-sm font-semibold">{brl(cents)}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-border bg-card p-4">
        <p className="mb-3 text-sm font-semibold text-foreground">Contato e endereço</p>
        <div className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between"><span className="text-muted-foreground">Email</span><span>{u.email}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">WhatsApp</span><span>{u.contato.whatsapp ?? '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">CPF</span><span>{u.cpf}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Ramo de atuação</span><span>{u.contato.ramoAtuacao ?? '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Site</span><span>{u.contato.site ?? '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">CEP</span><span>{u.endereco.cep ?? '—'}</span></div>
          <div className="flex justify-between sm:col-span-2"><span className="text-muted-foreground">Endereço</span><span>{[u.endereco.logradouro, u.endereco.numero, u.endereco.complemento].filter(Boolean).join(', ') || '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Bairro</span><span>{u.endereco.bairro ?? '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Cidade/UF</span><span>{u.endereco.cidade ? `${u.endereco.cidade}/${u.endereco.uf ?? ''}` : '—'}</span></div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => aprovarKyc.mutate()} className="rounded-xl border border-border px-4 py-2 text-sm">Aprovar KYC</button>
        <button onClick={() => rejeitarKyc.mutate()} className="rounded-xl border border-border px-4 py-2 text-sm">Rejeitar KYC</button>
        <button onClick={() => { const v = prompt('Novo limite diário (R$):', String(u.dailyLimitCents / 100)); if (v) limite.mutate(Math.round(parseFloat(v.replace(',', '.')) * 100)); }} className="rounded-xl border border-border px-4 py-2 text-sm">Ajustar limite ({brl(u.dailyLimitCents)})</button>
        <button
          onClick={() => {
            const wallet = confirm('OK = PIX Principal · Cancelar = PIX Plus') ? 'onlyup' : 'ggpix';
            const v = prompt('Valor a creditar (R$):', '');
            if (!v) return;
            const motivo = prompt('Motivo (aparece no extrato do usuário):', 'Crédito de teste');
            if (!motivo) return;
            creditarSaldo.mutate({ wallet, cents: Math.round(parseFloat(v.replace(',', '.')) * 100), motivo });
          }}
          disabled={creditarSaldo.isPending}
          className="rounded-xl border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-600 disabled:opacity-60"
        >
          Creditar saldo
        </button>
        <button
          onClick={() => partner.mutate(!u.partnerEnabled)}
          className={`rounded-xl border px-4 py-2 text-sm ${u.partnerEnabled ? 'border-lp-orange text-lp-orange' : 'border-border'}`}
        >
          {u.partnerEnabled ? 'Desativar modo parceiro' : 'Ativar modo parceiro'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={exportarPdf} className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground">Exportar dossiê (PDF)</button>
        <button onClick={exportarJson} className="rounded-xl border border-border px-4 py-2 text-sm font-medium">Exportar dossiê (JSON)</button>
      </div>

      <div className="rounded-3xl border border-border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">Taxa especial (override) por carteira</p>
          <div className="flex overflow-hidden rounded-lg border border-border text-xs font-medium">
            <button onClick={() => setFeeWallet('onlyup')} className={`px-3 py-1.5 ${feeWallet === 'onlyup' ? 'bg-lp-orange text-primary-foreground' : 'bg-transparent text-muted-foreground'}`}>PIX Principal</button>
            <button onClick={() => setFeeWallet('ggpix')} className={`px-3 py-1.5 ${feeWallet === 'ggpix' ? 'bg-lp-orange text-primary-foreground' : 'bg-transparent text-muted-foreground'}`}>PIX Plus</button>
            <button onClick={() => setFeeWallet('asaas')} className={`px-3 py-1.5 ${feeWallet === 'asaas' ? 'bg-lp-orange text-primary-foreground' : 'bg-transparent text-muted-foreground'}`}>Asaas</button>
          </div>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">{uf ? 'Override ativo nesta carteira (campos nulos herdam a global/carteira).' : 'Sem override nesta carteira — usa a taxa da carteira/global.'}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { const v = prompt('Cash-in % (vazio = herdar):', ''); const f = prompt('Cash-in fixo R$ (vazio = herdar):', ''); salvarFee.mutate({ cashInPercentBps: v ? Math.round(parseFloat(v.replace(',', '.')) * 100) : null, cashInFixedCents: f ? Math.round(parseFloat(f.replace(',', '.')) * 100) : null }); }} className="rounded-xl border border-border px-4 py-2 text-sm">Definir cash-in</button>
          <button onClick={() => { const v = prompt('Cash-out % (vazio = herdar):', ''); const f = prompt('Cash-out fixo R$ (vazio = herdar):', ''); salvarFee.mutate({ cashOutPercentBps: v ? Math.round(parseFloat(v.replace(',', '.')) * 100) : null, cashOutFixedCents: f ? Math.round(parseFloat(f.replace(',', '.')) * 100) : null }); }} className="rounded-xl border border-border px-4 py-2 text-sm">Definir cash-out</button>
          {uf && <button onClick={() => limparFee.mutate()} className="rounded-xl border border-destructive px-4 py-2 text-sm text-destructive">Remover override desta carteira</button>}
        </div>
      </div>

      <div className="rounded-3xl border border-border bg-card">
        <div className="border-b border-border p-4">
          <p className="text-sm font-semibold text-foreground">Transações detalhadas</p>
          <p className="text-xs text-muted-foreground">Clique numa linha pra expandir e, se for PIX recebido, consultar quem pagou direto no provedor.</p>
        </div>
        {txs?.items.map((tx) => <LinhaTransacao key={tx.id} tx={tx} />)}
        {txs && txs.items.length === 0 && <p className="p-4 text-sm text-muted-foreground">Sem transações.</p>}
        {txs && txs.total > TX_LIMIT && (
          <div className="flex items-center justify-between border-t border-border p-4 text-sm text-muted-foreground">
            <span>{txs.total} transações no total</span>
            <div className="flex gap-2">
              <button disabled={txPage === 0} onClick={() => setTxPage((p) => p - 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Anterior</button>
              <button disabled={!txs.hasMore} onClick={() => setTxPage((p) => p + 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
