import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';
import { listarAuditoriaFn } from '@/lib/api/admin-audit.functions';

export const Route = createFileRoute('/admin/auditoria')({
  head: () => ({ meta: [{ title: 'Admin — Auditoria' }] }),
  component: AdminAuditoria,
});

type Item = Awaited<ReturnType<typeof listarAuditoriaFn>>['items'][number];

const fmtDate = (d: string | Date) => new Date(d).toLocaleString('pt-BR');

const columns: DataTableColumn<Item>[] = [
  { id: 'data', header: 'Data', cell: (r) => fmtDate(r.createdAt), sortValue: (r) => new Date(r.createdAt) },
  { id: 'ator', header: 'Admin', cell: (r) => r.actorEmail ?? r.actorUserId ?? '—' },
  { id: 'acao', header: 'Ação', cell: (r) => r.action, mobileLabel: 'Ação' },
  { id: 'recurso', header: 'Recurso', cell: (r) => r.resource ?? '—', hideOnMobile: true },
  { id: 'ip', header: 'IP', cell: (r) => r.ip ?? '—', hideOnMobile: true },
  { id: 'resultado', header: 'Resultado', cell: (r) => r.result },
];

function AdminAuditoria() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(0);
  const limit = 30;

  const { data, isLoading } = useQuery({
    queryKey: ['admin-auditoria', action, page],
    queryFn: () => listarAuditoriaFn({ data: { action: action || undefined, limit, offset: page * limit } }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auditoria"
        subtitle="Histórico de todas as ações administrativas — quem fez o quê, quando e de onde."
      >
        <input
          value={action}
          onChange={(e) => { setAction(e.target.value); setPage(0); }}
          placeholder="Filtrar por ação (ex.: user.suspend)"
          className="w-full max-w-sm rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
      </PageHeader>

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        keyExtractor={(r) => r.id}
        isLoading={isLoading}
        pageSize={0}
        emptyState={<EmptyState variant="search" title="Nenhuma ação encontrada" description="Ajuste o filtro ou aguarde novas ações administrativas." />}
      />

      {data && data.total > limit && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{data.total} ações no total</span>
          <div className="flex gap-2">
            <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Anterior</button>
            <button disabled={(page + 1) * limit >= data.total} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40">Próxima</button>
          </div>
        </div>
      )}
    </div>
  );
}
