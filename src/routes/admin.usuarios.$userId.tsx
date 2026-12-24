import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, Eye, Minus, Plus, ShieldAlert, UserSearch } from 'lucide-react';
import type { WalletId } from '@/lib/payments/types';
import {
  detalheUsuarioFn, suspenderUsuarioFn, reativarUsuarioFn, ajustarLimiteFn, revisarKycFn, montarDossieFn,
  creditarSaldoFn, debitarSaldoFn, saldoPorCarteiraFn,
} from '@/lib/api/admin-usuarios.functions';
import { getUserFeesFn, setUserFeesFn, clearUserFeesFn } from '@/lib/api/admin-taxas.functions';
import { setPartnerEnabledFn } from '@/lib/api/partner.functions';
import { impersonarUsuarioFn } from '@/lib/api/admin-impersonate.functions';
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

/** Mesmos nomes públicos usados em app.receber.tsx — o usuário nunca vê o provedor real. */
const WALLET_LABEL: Record<WalletId, string> = {
  onlyup: 'PIX Principal', ggpix: 'PIX Plus', asaas: 'PIX Turbo', efi: 'PIX Temporário',
};
const WALLETS: WalletId[] = ['onlyup', 'ggpix', 'asaas', 'efi'];

/** Crédito/débito manual por carteira — mostra o saldo real de cada uma (getSaldoPorCarteira,
 *  a mesma fonte que trava saque por carteira em debitCashOut) pra admin decidir de onde tirar/
 *  pôr sem precisar adivinhar. Substitui os 3 prompt()/confirm() encadeados que existiam antes:
 *  sem visibilidade do saldo, sem opção de débito, e MUITO fácil de errar carteira (a escolha
 *  binária onlyup/ggpix era um confirm() sem rótulo nos botões). */
function SaldoPorCarteiraCard({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [wallet, setWallet] = useState<WalletId>('onlyup');
  const [valor, setValor] = useState('');
  const [motivo, setMotivo] = useState('');

  const qc = useQueryClient();
  const { data: saldos, isLoading } = useQuery({
    queryKey: ['admin-saldo-carteira', userId],
    queryFn: () => saldoPorCarteiraFn({ data: { userId } }),
  });

  const cents = Math.round((parseFloat(valor.replace(',', '.')) || 0) * 100);
  const podeEnviar = cents > 0 && motivo.trim().length >= 3;

  const invalidarTudo = () => {
    onDone();
    qc.invalidateQueries({ queryKey: ['admin-saldo-carteira', userId] });
  };

  const creditar = useMutation({
    mutationFn: () => creditarSaldoFn({ data: { userId, wallet, cents, motivo: motivo.trim() } }),
    onSuccess: () => { toast.success(`Creditado ${brl(cents)} em ${WALLET_LABEL[wallet]}`); setValor(''); setMotivo(''); invalidarTudo(); },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível creditar.'),
  });
  const debitar = useMutation({
    mutationFn: () => debitarSaldoFn({ data: { userId, wallet, cents, motivo: motivo.trim() } }),
    onSuccess: () => { toast.success(`Debitado ${brl(cents)} de ${WALLET_LABEL[wallet]}`); setValor(''); setMotivo(''); invalidarTudo(); },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível debitar (saldo insuficiente na carteira?).'),
  });

  const pending = creditar.isPending || debitar.isPending;

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold text-foreground">Creditar / debitar saldo por carteira</p>
      <p className="mt-1 text-xs text-muted-foreground">Ajuste manual. O motivo aparece no extrato do usuário.</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        {WALLETS.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => setWallet(w)}
            className={`rounded-xl border px-3 py-2 text-left text-sm transition-colors ${
              wallet === w ? 'border-lp-orange bg-lp-orange/10' : 'border-border hover:bg-muted/40'
            }`}
          >
            <p className="text-xs text-muted-foreground">{WALLET_LABEL[w]}</p>
            <p className="font-semibold tabular-nums">{isLoading ? '…' : brl(saldos?.[w] ?? 0)}</p>
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[160px_1fr]">
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="Valor (R$)"
          inputMode="decimal"
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-lp-orange"
        />
        <input
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Motivo (aparece no extrato do usuário)"
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-lp-orange"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={() => creditar.mutate()}
          disabled={!podeEnviar || pending}
          className="inline-flex items-center gap-1.5 rounded-xl border border-success px-4 py-2 text-sm font-medium text-success disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Creditar {cents > 0 ? brl(cents) : ''} em {WALLET_LABEL[wallet]}
        </button>
        <button
          onClick={() => {
            if (!confirm(`Confirma debitar ${brl(cents)} de ${WALLET_LABEL[wallet]}?`)) return;
            debitar.mutate();
          }}
          disabled={!podeEnviar || pending}
          className="inline-flex items-center gap-1.5 rounded-xl border border-destructive px-4 py-2 text-sm font-medium text-destructive disabled:opacity-50"
        >
          <Minus className="h-3.5 w-3.5" /> Debitar {cents > 0 ? brl(cents) : ''} de {WALLET_LABEL[wallet]}
        </button>
      </div>
    </div>
  );
}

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

  const [confirmarAcesso, setConfirmarAcesso] = useState(false);
  const impersonar = useMutation({
    mutationFn: () => impersonarUsuarioFn({ data: { userId } }),
    onSuccess: () => {
      // A sessão passou a ser de outro usuário: qualquer cache em memória é da conta errada.
      // Hard reload em vez de navigate — garante que nada do admin sobreviva na tela.
      qc.clear();
      window.location.href = '/app';
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Não foi possível acessar a conta.'),
  });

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
            {u.role !== 'admin' && (
              <button
                onClick={() => setConfirmarAcesso(true)}
                disabled={impersonar.isPending}
                title="Entrar na conta deste usuário para dar suporte"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500 px-4 py-2 text-sm font-medium text-amber-500 hover:bg-amber-500/10 disabled:opacity-50"
              >
                <Eye className="h-4 w-4" /> Acessar conta
              </button>
            )}
            {u.status === 'active'
              ? <button onClick={() => suspender.mutate()} className="rounded-xl border border-destructive px-4 py-2 text-sm font-medium text-destructive">Suspender</button>
              : <button onClick={() => reativar.mutate()} className="rounded-xl border border-success px-4 py-2 text-sm font-medium text-success">Reativar</button>}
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
          onClick={() => partner.mutate(!u.partnerEnabled)}
          className={`rounded-xl border px-4 py-2 text-sm ${u.partnerEnabled ? 'border-lp-orange text-lp-orange' : 'border-border'}`}
        >
          {u.partnerEnabled ? 'Desativar modo parceiro' : 'Ativar modo parceiro'}
        </button>
      </div>

      <SaldoPorCarteiraCard userId={userId} onDone={inval} />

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

      {confirmarAcesso && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              <h2 className="text-lg font-semibold">Acessar a conta deste usuário</h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Você vai navegar no LaranjaPay exatamente como <strong>{u.email}</strong> vê: painel,
              vendas, saldo e configurações.
            </p>

            <ul className="mt-4 space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <li>• Qualquer ação feita aqui acontece <strong>de verdade</strong>, em nome dele — inclusive saques e transferências.</li>
              <li>• A entrada e a saída ficam registradas no log de auditoria com o seu usuário.</li>
              <li>• Enquanto estiver na conta dele, você não terá acesso às telas de admin.</li>
              <li>• A sessão de suporte expira sozinha após 1 hora sem uso.</li>
            </ul>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setConfirmarAcesso(false)}
                disabled={impersonar.isPending}
                className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => impersonar.mutate()}
                disabled={impersonar.isPending}
                className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50"
              >
                {impersonar.isPending ? 'Entrando...' : 'Entrar na conta'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
