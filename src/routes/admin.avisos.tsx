import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban } from 'lucide-react';
import { listarAnunciosFn, criarAnuncioFn, desativarAnuncioFn } from '@/lib/api/admin-announcements.functions';
import { listarUsuariosFn } from '@/lib/api/admin-usuarios.functions';

export const Route = createFileRoute('/admin/avisos')({ component: AdminAvisos });

function AdminAvisos() {
  const qc = useQueryClient();
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<'global' | 'user'>('global');
  const [busca, setBusca] = useState('');
  const [targetUserId, setTargetUserId] = useState<string | null>(null);
  const [targetLabel, setTargetLabel] = useState('');

  const { data: anuncios = [] } = useQuery({ queryKey: ['admin-anuncios'], queryFn: () => listarAnunciosFn() });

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

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold text-white">Avisos</h1>
      <p className="mb-6 text-sm text-white/50">
        Pop-up exibido assim que o usuário loga, com 5s de contagem regressiva antes de poder fechar.
        Depois de fechado uma vez, não aparece mais para essa pessoa.
      </p>

      <div className="mb-8 rounded-2xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <h2 className="mb-4 text-sm font-mono uppercase tracking-[0.14em] text-white/40">Novo aviso</h2>
        <div className="grid gap-4">
          <textarea
            className="min-h-[100px] rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white"
            placeholder="Mensagem do aviso"
            value={message}
            maxLength={2000}
            onChange={(e) => setMessage(e.target.value)}
          />

          <div className="flex gap-3">
            <button
              onClick={() => setScope('global')}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${scope === 'global' ? 'bg-[#FF6A00] text-black' : 'border border-white/10 text-white/70'}`}
            >
              Global (todos os usuários)
            </button>
            <button
              onClick={() => setScope('user')}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${scope === 'user' ? 'bg-[#FF6A00] text-black' : 'border border-white/10 text-white/70'}`}
            >
              Usuário específico
            </button>
          </div>

          {scope === 'user' && (
            <div className="relative">
              <input
                className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white"
                placeholder="Buscar usuário por email, CPF ou nome"
                value={targetUserId ? targetLabel : busca}
                onChange={(e) => { setTargetUserId(null); setBusca(e.target.value); }}
              />
              {!targetUserId && busca.trim().length >= 2 && (buscaResultado?.items?.length ?? 0) > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-xl border border-white/10 bg-black/95 p-1 backdrop-blur-xl">
                  {buscaResultado!.items.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => { setTargetUserId(u.id); setTargetLabel(`${u.fullName ?? u.email} (${u.email})`); setBusca(''); }}
                      className="block w-full rounded-lg px-3 py-2 text-left text-sm text-white/80 hover:bg-white/5"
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
              className="rounded-xl bg-[#FF6A00] px-5 py-2 font-semibold text-black disabled:opacity-40"
            >
              Publicar aviso
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-3">
        {anuncios.map((a) => (
          <div key={a.id} className="flex items-start gap-4 rounded-xl border border-white/[0.08] bg-black/40 p-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center gap-2">
                <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-white/50">
                  {a.scope === 'global' ? 'Global' : `Individual · ${a.targetUserEmail ?? '—'}`}
                </span>
                {!a.active && <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-white/40">inativo</span>}
              </div>
              <p className="whitespace-pre-wrap text-sm text-white/80">{a.message}</p>
            </div>
            {a.active && (
              <button
                onClick={() => { if (confirm('Desativar este aviso?')) desativarMut.mutate(a.id); }}
                className="text-white/60 hover:text-red-400"
                title="Desativar"
              >
                <Ban className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        {anuncios.length === 0 && <p className="text-sm text-white/40">Nenhum aviso criado ainda.</p>}
      </div>
    </div>
  );
}
