import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X, Search, UserSearch, RotateCcw } from 'lucide-react';
import { listarTransacoesAdminFn, obterTransacaoAdminFn, consultarPagadorFn, adminRetryEnvioFn } from '@/lib/api/admin-transacoes.functions';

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

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Transações</h1>
        <p className="text-sm text-muted-foreground">Todas as transações do sistema, de todos os usuários.</p>
      </div>

      <Filtros f={f} setF={(nf) => { setF(nf); setPage(0); }} />

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Direção</th>
              <th className="px-4 py-3">Valor</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Carteira</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Carregando…</td></tr>}
            {data?.items.map((tx) => (
              <tr key={tx.id} onClick={() => setSelected(tx.id)} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted/40">
                <td className="px-4 py-3">
                  <p className="font-medium text-foreground">{tx.usuarioNome ?? tx.usuarioEmail}</p>
                  <p className="text-xs text-muted-foreground">{tx.usuarioEmail}</p>
                </td>
                <td className="px-4 py-3">{tx.direcao === 'cash_in' ? 'Recebimento' : 'Envio'}</td>
                <td className="px-4 py-3 font-medium tabular-nums">{brl(tx.valorBaseCents)}</td>
                <td className={`px-4 py-3 font-medium ${ESTADO_COLOR[tx.estado] ?? ''}`}>{ESTADO_LABEL[tx.estado] ?? tx.estado}</td>
                <td className="px-4 py-3 text-muted-foreground">{tx.provider}</td>
                <td className="px-4 py-3 text-muted-foreground">{fmtDate(tx.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  {tx.direcao === 'cash_out' && (tx.estado === 'failed' || tx.estado === 'rejected') && tx.pixKey && (
                    <button
                      onClick={(e) => { e.stopPropagation(); if (!retry.isPending) retry.mutate(tx.id); }}
                      disabled={retry.isPending}
                      title={`Reenviar ${brl(tx.valorBaseCents)} para ${tx.contraparte ?? 'destinatário'} (mesma chave PIX)`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-lp-orange hover:text-lp-orange disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {retry.isPending && retry.variables === tx.id ? 'Reenviando…' : 'Tentar novamente'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!isLoading && data?.items.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Nenhuma transação encontrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.total > limit && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{data.total} transações no total</span>
          <div className="flex gap-2">
            <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Anterior</button>
            <button disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Próxima</button>
          </div>
        </div>
      )}

      {selected && <DetalheModal id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
