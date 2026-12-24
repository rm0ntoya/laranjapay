import { createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';
import { listarCardVendasAdminFn } from '@/lib/api/card-vendas.functions';
import { estornarVendaCartaoFn } from '@/lib/api/admin-estorno.functions';

export const Route = createFileRoute('/admin/vendas-cartao')({
  head: () => ({ meta: [{ title: 'Admin — Vendas no Cartão' }] }),
  component: VendasCartaoAdmin,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);
const fmtDate = (d: string | Date | null) => (d ? new Date(d).toLocaleString('pt-BR') : '—');

const STATUS_LABEL: Record<string, string> = {
  pending: 'Processando', confirmed: 'Aprovada', received: 'Liquidada',
  refused: 'Recusada', refunded: 'Estornada', chargeback: 'Chargeback',
};
const STATUS_COLOR: Record<string, string> = {
  pending: 'text-muted-foreground', confirmed: 'text-warning', received: 'text-success',
  refused: 'text-destructive', refunded: 'text-destructive', chargeback: 'text-destructive',
};

type Venda = Awaited<ReturnType<typeof listarCardVendasAdminFn>>['items'][number];

function VendasCartaoAdmin() {
  const [status, setStatus] = useState('');
  const [alvo, setAlvo] = useState<Venda | null>(null);
  const [motivo, setMotivo] = useState('');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-card-vendas', status],
    queryFn: () => listarCardVendasAdminFn({ data: { limit: 100, ...(status ? { status: status as Venda['status'] } : {}) } }),
  });

  const estorno = useMutation({
    mutationFn: (v: Venda) => estornarVendaCartaoFn({ data: { cardCobrancaId: v.id, motivo: motivo.trim() || undefined } }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['admin-card-vendas'] });
      setAlvo(null);
      setMotivo('');
      const acao = r.debitadoCents > 0 ? `${brl(r.debitadoCents)} debitado do saldo` : `${brl(r.canceladoPendenteCents)} cancelado antes da liberação`;
      const negativo = r.saldoDepoisCents < 0 ? ` Saldo do vendedor ficou negativo: ${brl(r.saldoDepoisCents)}.` : '';
      toast.success(`Estorno aplicado — ${acao}.${negativo}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Não foi possível estornar.'),
  });

  const columns = useMemo<DataTableColumn<Venda>[]>(() => [
    {
      id: 'data',
      header: 'Data',
      cell: (r) => <span className="text-muted-foreground">{fmtDate(r.createdAt)}</span>,
      sortValue: (r) => new Date(r.createdAt),
    },
    {
      id: 'vendedor',
      header: 'Vendedor',
      cell: (r) => <span className="truncate">{r.vendedorEmail ?? '—'}</span>,
      sortValue: (r) => r.vendedorEmail ?? '',
    },
    {
      id: 'origem',
      header: 'Origem',
      cell: (r) => (
        <span className="truncate">
          {r.linkSlug ? `/pay/${r.linkSlug}` : (r.descricao ?? '—')}
        </span>
      ),
    },
    {
      id: 'pagador',
      header: 'Pagador',
      cell: (r) => <span className="truncate">{r.payerName}</span>,
      sortValue: (r) => r.payerName,
    },
    {
      id: 'cartao',
      header: 'Cartão',
      cell: (r) => (
        <span className="text-muted-foreground">
          {r.installmentCount}x {r.cardBrand ?? ''} {r.cardLast4 ? `****${r.cardLast4}` : ''}
        </span>
      ),
    },
    { id: 'valor', header: 'Valor', monetary: true, cell: (r) => brl(r.valorCents), sortValue: (r) => r.valorCents },
    { id: 'liquido', header: 'Líquido', monetary: true, cell: (r) => brl(r.liquidoCents), sortValue: (r) => r.liquidoCents },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <span className={STATUS_COLOR[r.status] ?? 'text-muted-foreground'}>
          {STATUS_LABEL[r.status] ?? r.status}
        </span>
      ),
      sortValue: (r) => r.status,
    },
    {
      id: 'extrato',
      header: 'No extrato',
      cell: (r) =>
        r.transacaoId
          ? <span className="text-success">creditado</span>
          : <span className="text-warning">{r.availableAt ? `libera ${fmtDate(r.availableAt)}` : 'não'}</span>,
    },
    {
      id: 'asaas',
      header: 'Asaas',
      hideOnMobile: true,
      cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.asaasPaymentId ?? '—'}</span>,
    },
    {
      id: 'acoes',
      header: 'Ações',
      cell: (r) =>
        r.status === 'chargeback' || r.status === 'refunded' || r.status === 'refused' ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <button
            onClick={() => setAlvo(r)}
            className="rounded-lg border border-destructive/40 px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
          >
            Remover saldo
          </button>
        ),
    },
  ], []);

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendas no Cartão"
        subtitle="Cobranças de cartão de crédito (tabela card_cobrancas). Só entram em Transações quando o saldo é liberado."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Vendas listadas</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{data?.total ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Líquido a liberar (plataforma)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{brl(data?.pendenteCents ?? 0)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Filtrar por status</p>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([v, label]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        data={items}
        columns={columns}
        keyExtractor={(r) => r.id}
        isLoading={isLoading}
        pageSize={25}
        density="compact"
        emptyState={<EmptyState variant="inbox" title="Nenhuma venda no cartão" description="Nenhuma cobrança de cartão de crédito registrada." />}
      />

      {alvo && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-destructive">Remover saldo desta venda</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Use quando o comprador contestou a compra no banco. O vendedor é notificado de que
              o comprador solicitou o estorno.
            </p>

            <dl className="mt-4 space-y-1.5 rounded-xl border border-border bg-background p-3 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Vendedor</dt><dd>{alvo.vendedorEmail ?? '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Pagador</dt><dd>{alvo.payerName}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Valor</dt><dd className="tabular-nums">{brl(alvo.valorCents)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Líquido a debitar</dt><dd className="tabular-nums font-semibold">{brl(alvo.liquidoCents)}</dd></div>
            </dl>

            <p className="mt-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
              {alvo.transacaoId
                ? 'O valor já foi creditado no saldo. Se o vendedor já sacou, o saldo dele ficará NEGATIVO.'
                : 'O valor ainda não foi liberado: ele sai do saldo pendente e não será creditado, mesmo que a Asaas confirme a liquidação depois.'}
            </p>

            <label className="mt-4 block text-sm">
              <span className="text-muted-foreground">Motivo (opcional, fica no log de auditoria)</span>
              <input
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={300}
                placeholder="Ex.: contestação no emissor, protocolo 12345"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
            </label>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => { setAlvo(null); setMotivo(''); }}
                disabled={estorno.isPending}
                className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => estorno.mutate(alvo)}
                disabled={estorno.isPending}
                className="rounded-xl bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50"
              >
                {estorno.isPending ? 'Estornando...' : 'Confirmar estorno'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
