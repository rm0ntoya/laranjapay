import { createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X, Search, UserSearch, RotateCcw } from 'lucide-react';
import { listarTransacoesAdminFn, obterTransacaoAdminFn, consultarPagadorFn, adminRetryEnvioFn } from '@/lib/api/admin-transacoes.functions';
import { estornarTransacaoFn } from '@/lib/api/admin-estorno.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';

export const Route = createFileRoute('/admin/transacoes')({
  head: () => ({ meta: [{ title: 'Admin — Transações' }] }),
  component: Transacoes,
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

type TxItem = NonNullable<Awaited<ReturnType<typeof listarTransacoesAdminFn>>>['items'][number];

function Filtros({ f, setF }: { f: Record<string, string>; setF: (f: Record<string, string>) => void }) {
  return (
    <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-4">
      <div className="relative flex-1 min-w-[220px]">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          placeholder="Buscar por contraparte, nome ou email"
          value={f.busca ?? ''}
          onChange={(e) => setF({ ...f, busca: e.target.value })}
          className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-sm"
        />
      </div>
      <select value={f.direcao ?? ''} onChange={(e) => setF({ ...f, direcao: e.target.value })} className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
        <option value="">Direção (todas)</option>
        <option value="cash_in">Recebimento</option>
        <option value="cash_out">Envio</option>
      </select>
      <select value={f.estado ?? ''} onChange={(e) => setF({ ...f, estado: e.target.value })} className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
        <option value="">Status (todos)</option>
        {Object.entries(ESTADO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <select value={f.provider ?? ''} onChange={(e) => setF({ ...f, provider: e.target.value })} className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
        <option value="">Carteira (todas)</option>
        <option value="onlyup">OnlyUp</option>
        <option value="ggpix">GGPix</option>
      </select>
      <input type="date" value={f.de ?? ''} onChange={(e) => setF({ ...f, de: e.target.value })} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
      <input type="date" value={f.ate ?? ''} onChange={(e) => setF({ ...f, ate: e.target.value })} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
    </div>
  );
}

function DetalheModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: tx } = useQuery({ queryKey: ['admin-tx', id], queryFn: () => obterTransacaoAdminFn({ data: { id } }) });
  const pagador = useMutation({ mutationFn: () => consultarPagadorFn({ data: { id } }) });

  if (!tx) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 shadow-elevated" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Transação</p>
            <p className={`text-lg font-bold ${ESTADO_COLOR[tx.estado] ?? ''}`}>{ESTADO_LABEL[tx.estado] ?? tx.estado}</p>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Usuário</span><span className="font-medium text-foreground">{tx.usuarioNome ?? tx.usuarioEmail}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Email</span><span>{tx.usuarioEmail}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Direção</span><span>{tx.direcao === 'cash_in' ? 'Recebimento' : 'Envio'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Carteira</span><span>{tx.provider}</span></div>
          <div className="flex justify-between border-t border-border pt-2"><span className="text-muted-foreground">Valor bruto</span><span className="font-medium">{brl(tx.valorBaseCents)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Taxa</span><span>− {brl(tx.taxaCents)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Custo do fornecedor</span><span>{brl(tx.custoGatewayCents)}</span></div>
          <div className="flex justify-between border-t border-border pt-2 font-semibold"><span>Líquido</span><span>{brl(tx.liquidoCents)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Contraparte (registrada)</span><span>{tx.contraparte ?? '—'}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Data</span><span>{fmtDate(tx.createdAt)}</span></div>
          {tx.estornada && <div className="flex justify-between text-destructive"><span>Estornada em</span><span>{tx.estornadaEm ? fmtDate(tx.estornadaEm) : '—'}</span></div>}
        </div>

        {tx.providerRef && (
          <div className="mt-4 border-t border-border pt-4">
            <button
              onClick={() => pagador.mutate()}
              disabled={pagador.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              <UserSearch className="h-4 w-4" /> {pagador.isPending ? 'Consultando…' : 'Ver quem pagou (consulta ao provedor)'}
            </button>
            {pagador.isError && <p className="mt-2 text-xs text-destructive">Não foi possível consultar o provedor.</p>}
            {pagador.data && (
              <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Nome</span><span className="font-medium">{pagador.data.counterparty?.name ?? '—'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Documento</span><span className="font-medium">{pagador.data.counterparty?.document ?? '—'}</span></div>
                {pagador.data.counterparty?.bankName && <div className="flex justify-between"><span className="text-muted-foreground">Banco</span><span>{pagador.data.counterparty.bankName}</span></div>}
                <div className="flex justify-between"><span className="text-muted-foreground">Status no provedor</span><span>{pagador.data.status}</span></div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Transacoes() {
  const [f, setF] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [estornoAlvo, setEstornoAlvo] = useState<TxItem | null>(null);
  const [estornoMotivo, setEstornoMotivo] = useState('');
  const limit = 20;
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-transacoes', f, page],
    queryFn: () => listarTransacoesAdminFn({ data: { ...f, direcao: f.direcao || undefined, estado: f.estado || undefined, provider: f.provider || undefined, de: f.de || undefined, ate: f.ate || undefined, busca: f.busca || undefined, limit, offset: page * limit } as any }),
  });

  const retry = useMutation({
    mutationFn: (transacaoId: string) =>
      adminRetryEnvioFn({ data: { transacaoId, idempotencyKey: crypto.randomUUID() } }),
    onSuccess: (r) => {
      toast.success(`Reenviado: ${r.valor ? `R$ ${r.valor}` : ''} — ${r.status === 'completed' ? 'concluído' : 'em processamento'}`);
      void queryClient.invalidateQueries({ queryKey: ['admin-transacoes'] });
    },
    onError: (err) => {
      toast.error((err as { message?: string })?.message ?? 'Falha ao reenviar.');
      void queryClient.invalidateQueries({ queryKey: ['admin-transacoes'] });
    },
  });

  const estorno = useMutation({
    mutationFn: (tx: TxItem) =>
      estornarTransacaoFn({ data: { transacaoId: tx.id, motivo: estornoMotivo.trim() || undefined } }),
    onSuccess: (r) => {
      setEstornoAlvo(null);
      setEstornoMotivo('');
      const negativo = r.saldoDepoisCents < 0 ? ` Saldo do usuário ficou negativo: ${brl(r.saldoDepoisCents)}.` : '';
      toast.success(`Estorno aplicado — ${brl(r.debitadoCents)} debitado.${negativo}`);
      void queryClient.invalidateQueries({ queryKey: ['admin-transacoes'] });
    },
    onError: (err) => toast.error((err as { message?: string })?.message ?? 'Falha ao estornar.'),
  });

  const columns: DataTableColumn<TxItem>[] = useMemo(() => [
    {
      id: 'usuario', header: 'Usuário',
      cell: (tx) => <div><p className="font-medium text-foreground">{tx.usuarioNome ?? tx.usuarioEmail}</p><p className="text-xs text-muted-foreground">{tx.usuarioEmail}</p></div>,
    },
    { id: 'direcao', header: 'Direção', cell: (tx) => tx.direcao === 'cash_in' ? 'Recebimento' : 'Envio', hideOnMobile: true },
    { id: 'valor', header: 'Valor', cell: (tx) => brl(tx.valorBaseCents), monetary: true, sortValue: (tx) => tx.valorBaseCents },
    { id: 'status', header: 'Status', cell: (tx) => <span className={ESTADO_COLOR[tx.estado] ?? ''}>{ESTADO_LABEL[tx.estado] ?? tx.estado}</span> },
    { id: 'carteira', header: 'Carteira', cell: (tx) => tx.provider, hideOnMobile: true },
    { id: 'data', header: 'Data', cell: (tx) => fmtDate(tx.createdAt), sortValue: (tx) => new Date(tx.createdAt), hideOnMobile: true },
    {
      id: 'acao', header: '', align: 'right',
      cell: (tx) => tx.direcao === 'cash_out' && (tx.estado === 'failed' || tx.estado === 'rejected') && tx.pixKey ? (
        <button
          onClick={(e) => { e.stopPropagation(); if (!retry.isPending) retry.mutate(tx.id); }}
          disabled={retry.isPending}
          title={`Reenviar ${brl(tx.valorBaseCents)} para ${tx.contraparte ?? 'destinatário'} (mesma chave PIX)`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-lp-orange hover:text-lp-orange disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {retry.isPending && retry.variables === tx.id ? 'Reenviando…' : 'Tentar novamente'}
        </button>
      ) : tx.direcao === 'cash_in' && tx.estado === 'completed' ? (
        <button
          onClick={(e) => { e.stopPropagation(); setEstornoAlvo(tx); }}
          title={`Estornar ${brl(tx.valorBaseCents)} — o comprador contestou no banco`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10"
        >
          Remover saldo
        </button>
      ) : null,
    },
  ], [retry]);

  return (
    <div className="space-y-4">
      <PageHeader title="Transações" subtitle="Todas as transações do sistema, de todos os usuários." />
      <Filtros f={f} setF={(nf) => { setF(nf); setPage(0); }} />
      <DataTable
        data={data?.items ?? []}
        columns={columns}
        keyExtractor={(tx) => tx.id}
        isLoading={isLoading}
        pageSize={0}
        onRowClick={(tx) => setSelected(tx.id)}
        emptyState={<EmptyState variant="search" title="Nenhuma transação encontrada" description="Ajuste os filtros acima." />}
      />
      {data && data.total > limit && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{data.total} transações no total</span>
          <div className="flex gap-2">
            <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Anterior</button>
            <button disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Próxima</button>
          </div>
        </div>
      )}

      {estornoAlvo && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-destructive">Remover saldo desta transação</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Use quando o comprador contestou o pagamento no banco. O usuário é notificado de que
              o comprador solicitou o estorno.
            </p>

            <dl className="mt-4 space-y-1.5 rounded-xl border border-border bg-background p-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Usuário</dt><dd>{estornoAlvo.usuarioEmail}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Contraparte</dt><dd>{estornoAlvo.contraparte ?? '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Valor</dt><dd className="tabular-nums">{brl(estornoAlvo.valorBaseCents)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Carteira</dt><dd>{estornoAlvo.provider}</dd></div>
            </dl>

            <p className="mt-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              É debitado o valor LÍQUIDO que entrou no saldo. Se o usuário já sacou, o saldo dele
              ficará NEGATIVO.
            </p>

            <label className="mt-4 block text-sm">
              <span className="text-muted-foreground">Motivo (opcional, fica no log de auditoria)</span>
              <input
                value={estornoMotivo}
                onChange={(e) => setEstornoMotivo(e.target.value)}
                maxLength={300}
                placeholder="Ex.: contestação no emissor, protocolo 12345"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => { setEstornoAlvo(null); setEstornoMotivo(''); }}
                disabled={estorno.isPending}
                className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => estorno.mutate(estornoAlvo)}
                disabled={estorno.isPending}
                className="rounded-xl bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50"
              >
                {estorno.isPending ? 'Estornando...' : 'Confirmar estorno'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selected && <DetalheModal id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
