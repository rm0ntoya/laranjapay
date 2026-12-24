import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ShieldAlert } from 'lucide-react';
import { getImpersonationStatusFn, pararImpersonationFn } from '@/lib/api/admin-impersonate.functions';

/** Barra fixa no topo enquanto um admin está vendo a conta de um usuário.
 *
 *  Existe para que seja impossível esquecer que a sessão não é sua: sem ela, um admin pode
 *  agir na conta alheia achando que está na própria. Por isso é fixa, ocupa a largura toda e
 *  não tem botão de fechar — a única saída é sair da impersonação. */
export function ImpersonationBanner() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['impersonation-status'],
    queryFn: () => getImpersonationStatusFn(),
    staleTime: 30_000,
    retry: false,
  });

  const sair = useMutation({
    mutationFn: () => pararImpersonationFn(),
    onSuccess: async () => {
      // A sessão trocou de usuário: todo cache em memória é de outra conta.
      queryClient.clear();
      await navigate({ to: '/admin/usuarios' });
      // Recarrega para descartar qualquer estado de componente da sessão anterior.
      window.location.reload();
    },
  });

  if (!data?.impersonando) return null;

  return (
    <div className="sticky top-0 z-[60] flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-amber-400/40 bg-amber-500 px-4 py-2 text-sm text-black">
      <ShieldAlert className="h-4 w-4 shrink-0" />
      <span className="font-semibold">Modo suporte</span>
      <span className="min-w-0 flex-1 truncate">
        Você está vendo a conta de <strong>{data.usuarioNome ?? data.usuarioEmail}</strong>
        {data.usuarioNome && data.usuarioEmail ? ` (${data.usuarioEmail})` : ''}. Ações feitas aqui
        acontecem de verdade, em nome dele.
      </span>
      <button
        onClick={() => sair.mutate()}
        disabled={sair.isPending}
        className="shrink-0 rounded-lg bg-black px-3 py-1 text-xs font-semibold text-amber-400 hover:bg-black/80 disabled:opacity-60"
      >
        {sair.isPending ? 'Saindo...' : 'Sair do modo suporte'}
      </button>
    </div>
  );
}
