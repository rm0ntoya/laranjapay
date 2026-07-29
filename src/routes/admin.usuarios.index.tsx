import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search, UserPlus } from 'lucide-react';
import { listarUsuariosFn, criarUsuarioAprovadoFn } from '@/lib/api/admin-usuarios.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import { EmptyState } from '@/components/ui-pro/EmptyState';

export const Route = createFileRoute('/admin/usuarios/')({
  head: () => ({ meta: [{ title: 'Admin — Usuários' }] }),
  component: Usuarios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

type Item = Awaited<ReturnType<typeof listarUsuariosFn>>['items'][number];

function CriarUsuarioForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');

  const criar = useMutation({
    mutationFn: () => criarUsuarioAprovadoFn({ data: { email, cpf, username, fullName: fullName || undefined, password } }),
    onSuccess: (u) => { toast.success(`Conta criada: ${u.username}`); onCreated(); onClose(); },
    onError: (err) => toast.error((err as { message?: string })?.message ?? 'Não foi possível criar a conta.'),
  });

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-1 text-sm font-semibold text-foreground">Criar conta pré-aprovada</p>
      <p className="mb-3 text-xs text-muted-foreground">Pula verificação de documento/email/telefone — a conta já entra com KYC aprovado. Use só para onboarding manual (cliente atendido offline).</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="CPF/CNPJ" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Nome de usuário" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nome completo (opcional)" className="rounded-lg border border-border bg-background px-3 py-2 text-sm" />
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="text" placeholder="Senha inicial (mín. 8)" className="rounded-lg border border-border bg-background px-3 py-2 text-sm sm:col-span-2" />
      </div>
      <div className="mt-3 flex gap-2">
        <button disabled={criar.isPending || !email || !cpf || !username || password.length < 8} onClick={() => criar.mutate()}
          className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {criar.isPending ? 'Criando…' : 'Criar conta'}
        </button>
        <button onClick={onClose} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
      </div>
    </div>
  );
}

function Usuarios() {
  const [q, setQ] = useState('');
  const [criando, setCriando] = useState(false);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-usuarios', q], queryFn: () => listarUsuariosFn({ data: { q: q || undefined, limit: 30, offset: 0 } }) });

  const columns: DataTableColumn<Item>[] = [
    {
      id: 'usuario', header: 'Usuário',
      cell: (u) => <div><p className="font-medium text-foreground">{u.fullName ?? u.username ?? u.email}</p><p className="text-xs text-muted-foreground">{u.email}</p></div>,
    },
    { id: 'status', header: 'Status', cell: (u) => <span className={u.status === 'active' ? 'text-success' : 'text-destructive'}>{u.status}</span> },
    { id: 'kyc', header: 'KYC', cell: (u) => u.kycStatus, hideOnMobile: true },
    { id: 'saldo', header: 'Saldo', cell: (u) => brl(u.saldoDisponivelCents), monetary: true, sortValue: (u) => u.saldoDisponivelCents },
    { id: 'acao', header: '', cell: (u) => <Link to="/admin/usuarios/$userId" params={{ userId: u.id }} className="text-lp-orange hover:underline">Abrir</Link>, align: 'right' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Usuários"
        subtitle={data ? `${data.total} usuário(s)` : undefined}
        actions={!criando && (
          <button onClick={() => setCriando(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium">
            <UserPlus className="h-4 w-4" /> Criar conta
          </button>
        )}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, email, usuário ou CPF..." className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" />
        </div>
      </PageHeader>

      {criando && <CriarUsuarioForm onClose={() => setCriando(false)} onCreated={() => qc.invalidateQueries({ queryKey: ['admin-usuarios'] })} />}

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        keyExtractor={(u) => u.id}
        isLoading={isLoading}
        pageSize={0}
        emptyState={<EmptyState variant="search" title="Nenhum usuário encontrado" description="Ajuste a busca acima." />}
      />
    </div>
  );
}
