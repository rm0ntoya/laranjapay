import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban } from 'lucide-react';
import { listarAnunciosFn, criarAnuncioFn, desativarAnuncioFn } from '@/lib/api/admin-announcements.functions';
import { listarUsuariosFn } from '@/lib/api/admin-usuarios.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';

type Anuncio = Awaited<ReturnType<typeof listarAnunciosFn>>[number];

export const Route = createFileRoute('/admin/avisos')({ component: AdminAvisos });

function AdminAvisos() {
  const qc = useQueryClient();
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<'global' | 'user'>('global');
  const [busca, setBusca] = useState('');
  const [targetUserId, setTargetUserId] = useState<string | null>(null);
  const [targetLabel, setTargetLabel] = useState('');

  const { data: anuncios = [], isLoading } = useQuery({ queryKey: ['admin-anuncios'], queryFn: () => listarAnunciosFn() });

  const { data: buscaResultado } = useQuery({
    queryKey: ['admin-usuarios-busca-anuncio', busca],
    queryFn: () => listarUsuariosFn({ data: { q: busca, limit: 8, offset: 0 } }),
    enabled: scope === 'user' && busca.trim().length >= 2,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-anuncios'] });

  const criarMut = useMutation({
    mutationFn: () => criarAnuncioFn({ data: { message: message.trim(), scope, targetUserId: scope === 'user' ? targetUserId ?? undefined : undefined } }),
    onSuccess: () => {
      toast.success('Aviso criado');
      setMessage(''); setScope('global'); setBusca(''); setTargetUserId(null); setTargetLabel('');
      invalidate();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao criar aviso'),
  });

  const desativarMut = useMutation({
    mutationFn: (id: string) => desativarAnuncioFn({ data: { id } }),
    onSuccess: () => { toast.success('Aviso desativado'); invalidate(); },
    onError: () => toast.error('Erro ao desativar'),
  });

  const canSave = message.trim().length > 0 && (scope === 'global' || !!targetUserId);

  const columns: DataTableColumn<Anuncio>[] = useMemo(() => [
    {
      id: 'escopo',
      header: 'Escopo',
      cell: (a) => (
        <span className="rounded bg-muted px-2 py-0.5 text-[10px] uppercase text-muted-foreground">
          {a.scope === 'global' ? 'Global' : `Individual · ${a.targetUserEmail ?? '—'}`}
        </span>
      ),
      sortValue: (a) => a.scope,
    },
    {
      id: 'mensagem',
      header: 'Mensagem',
      cell: (a) => <p className="whitespace-pre-wrap text-sm text-foreground">{a.message}</p>,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (a) =>
        a.active ? (
          <span className="text-sm text-foreground">ativo</span>
        ) : (
          <span className="rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">inativo</span>
        ),
      sortValue: (a) => (a.active ? 1 : 0),
    },
    {
      id: 'acao',
      header: 'Ação',
      cell: (a) =>
        a.active ? (
          <button
            onClick={() => { if (confirm('Desativar este aviso?')) desativarMut.mutate(a.id); }}
            className="text-muted-foreground hover:text-red-400"
            title="Desativar"
          >
            <Ban className="h-4 w-4" />
          </button>
        ) : null,
      align: 'center',
    },
  ], [desativarMut]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PageHeader
        title="Avisos"
        subtitle="Pop-up exibido assim que o usuário loga, com 5s de contagem antes de poder fechar. Depois de fechado uma vez, não aparece mais."
      />

      <div className="mb-8 mt-6 rounded-3xl border border-border bg-card p-6 backdrop-blur-xl">
        <h2 className="mb-4 text-sm font-mono uppercase tracking-[0.14em] text-muted-foreground">Novo aviso</h2>
        <div className="grid gap-4">
          <textarea
            className="min-h-[100px] rounded-xl border border-border bg-background px-4 py-2 text-foreground"
            placeholder="Mensagem do aviso"
            value={message}
            maxLength={2000}
            onChange={(e) => setMessage(e.target.value)}
          />

          <div className="flex gap-3">
            <button
              onClick={() => setScope('global')}
              className={scope === 'global' ? 'rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground' : 'rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted-foreground'}
            >
              Global (todos os usuários)
            </button>
            <button
              onClick={() => setScope('user')}
              className={scope === 'user' ? 'rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground' : 'rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted-foreground'}
            >
              Usuário específico
            </button>
          </div>

          {scope === 'user' && (
            <div className="relative">
              <input
                className="w-full rounded-xl border border-border bg-background px-4 py-2 text-foreground"
                placeholder="Buscar usuário por email, CPF ou nome"
                value={targetUserId ? targetLabel : busca}
                onChange={(e) => { setTargetUserId(null); setBusca(e.target.value); }}
              />
              {!targetUserId && busca.trim().length >= 2 && (buscaResultado?.items?.length ?? 0) > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-xl border border-border bg-card p-1 backdrop-blur-xl">
                  {buscaResultado!.items.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => { setTargetUserId(u.id); setTargetLabel(`${u.fullName ?? u.email} (${u.email})`); setBusca(''); }}
                      className="block w-full rounded-lg px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted"
                    >
                      {u.fullName ?? '—'} · {u.email}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <button
              disabled={!canSave || criarMut.isPending}
              onClick={() => criarMut.mutate()}
              className="rounded-xl bg-gradient-brand px-5 py-2 font-semibold text-primary-foreground disabled:opacity-40"
            >
              Publicar aviso
            </button>
          </div>
        </div>
      </div>

      <DataTable
        data={anuncios}
        columns={columns}
        keyExtractor={(a) => a.id}
        isLoading={isLoading}
        emptyState={<p className="text-sm text-muted-foreground">Nenhum aviso criado ainda.</p>}
      />
    </div>
  );
}
