import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight } from 'lucide-react';
import { listWalletsFn } from '@/lib/api/crypto.functions';
import { BrandLoader } from '@/components/ui/brand-loader';

export const Route = createFileRoute('/app/cripto/')({
  component: CryptoIndex,
});

function CryptoIndex() {
  const { data, isLoading } = useQuery({ queryKey: ['crypto-wallets'], queryFn: () => listWalletsFn() });

  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;

  const wallets = data?.wallets ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">Cripto</h1>
        <div className="flex gap-2">
          <Link to="/app/cripto/receber" className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground"><ArrowDownLeft className="h-4 w-4" /> Receber</Link>
          <Link to="/app/cripto/enviar" className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground"><ArrowUpRight className="h-4 w-4" /> Enviar</Link>
          <Link to="/app/cripto/converter" className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground"><ArrowLeftRight className="h-4 w-4" /> Converter</Link>
        </div>
      </div>

      {wallets.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
          Nenhuma carteira ainda. Toque em <span className="font-semibold text-foreground">Receber</span> para gerar seu primeiro endereço.
        </div>
      ) : (
        <ul className="space-y-3">
          {wallets.map((w) => (
            <li key={w.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div>
                <p className="font-semibold text-foreground">{w.label}</p>
                {Number(w.pending) > 0 && <p className="text-xs text-amber-500">+{w.pending} confirmando…</p>}
              </div>
              <p className="font-mono text-lg font-bold text-foreground">{w.saldo} <span className="text-sm text-muted-foreground">{w.asset}</span></p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
