import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { listarUsuariosFn } from '@/lib/api/admin-usuarios.functions';

export const Route = createFileRoute('/admin/usuarios/')({
  head: () => ({ meta: [{ title: 'Admin — Usuários' }] }),
  component: Usuarios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

function Usuarios() {
  const [q, setQ] = useState('');
  const { data } = useQuery({ queryKey: ['admin-usuarios', q], queryFn: () => listarUsuariosFn({ data: { q: q || undefined, limit: 30, offset: 0 } }) });
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-foreground">Usuários</h1>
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
                <td className="p-3 text-right"><Link to="/admin/usuarios/$userId" params={{ userId: u.id }} className="text-ultra-blue hover:underline">Abrir</Link></td>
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
