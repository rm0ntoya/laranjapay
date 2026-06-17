import { Badge } from '@/components/ui/badge';
import { Link } from '@tanstack/react-router';
import type { ApiApp } from '@/db/schema';

const SCOPE_LABELS: Record<string, string> = {
  cashin: 'Receber', cashout: 'Enviar', balance: 'Saldo',
  transactions: 'Extrato', profile: 'Perfil',
};

export function AppCard({ app }: { app: ApiApp }) {
  return (
    <Link
      to="/app/api/$appId"
      params={{ appId: app.id }}
      className="block rounded-2xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{app.name}</p>
          <p className="mt-0.5 font-mono text-xs text-foreground/50">{app.clientId}</p>
        </div>
        <Badge variant={app.active ? 'default' : 'secondary'}>
          {app.active ? 'Ativo' : 'Inativo'}
        </Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {app.scopes.map(s => (
          <span key={s} className="rounded-full bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-500">
            {SCOPE_LABELS[s] ?? s}
          </span>
        ))}
      </div>
    </Link>
  );
}
