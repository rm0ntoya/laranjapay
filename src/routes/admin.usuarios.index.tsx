import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search, UserPlus } from 'lucide-react';
import { listarUsuariosFn, criarUsuarioAprovadoFn } from '@/lib/api/admin-usuarios.functions';

export const Route = createFileRoute('/admin/usuarios/')({
  head: () => ({ meta: [{ title: 'Admin — Usuários' }] }),
  component: Usuarios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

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
        <button
          disabled={criar.isPending || !email || !cpf || !username || password.length < 8}
          onClick={() => criar.mutate()}
          className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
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
  const { data } = useQuery({ queryKey: ['admin-usuarios', q], queryFn: () => listarUsuariosFn({ data: { q: q || undefined, limit: 30, offset: 0 } }) });
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">Usuários</h1>
        {!criando && (
          <button onClick={() => setCriando(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-medium">
            <UserPlus className="h-4 w-4" /> Criar conta
          </button>
        )}
      </div>
      {criando && <CriarUsuarioForm onClose={() => setCriando(false)} onCreated={() => qc.invalidateQueries({ queryKey: ['admin-usuarios'] })} />}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, email, usuário ou CPF..." className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" />
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr><th className="p-3">Usuário</th><th className="p-3">Status</th><th className="p-3">KYC</th><th className="p-3 text-right">Saldo</th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {(data?.items ?? []).map((u) => (
              <tr key={u.id} className="border-b border-border/50">
                <td className="p-3"><p className="font-medium text-foreground">{u.fullName ?? u.username ?? u.email}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
                <td className="p-3"><span className={u.status === 'active' ? 'text-emerald-600' : 'text-destructive'}>{u.status}</span></td>
                <td className="p-3 text-muted-foreground">{u.kycStatus}</td>
                <td className="p-3 text-right font-medium">{brl(u.saldoDisponivelCents)}</td>
                <td className="p-3 text-right"><Link to="/admin/usuarios/$userId" params={{ userId: u.id }} className="text-lp-orange hover:underline">Abrir</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.items.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nenhum usuário.</p>}
      </div>
      {data && <p className="text-xs text-muted-foreground">{data.total} usuário(s)</p>}
    </div>
  );
}
