import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { getCryptoTxFn } from '@/lib/api/crypto.functions';
import { BrandLoader } from '@/components/ui/brand-loader';

export const Route = createFileRoute('/app/cripto/$id')({ component: Detalhe });

function Detalhe() {
  const { id } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: ['crypto-tx', id], queryFn: () => getCryptoTxFn({ data: { id } }) });

  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;
  const tx = data?.tx;
  if (!tx) return <div className="p-8 text-center text-muted-foreground">Transação não encontrada.</div>;

  const rows: [string, string][] = [
    ['Tipo', tx.direcao],
    ['Estado', tx.estado],
    ['Ativo', `${tx.asset} (${tx.network})`],
    ['Valor', `${tx.amount} ${tx.asset}`],
    ['Taxa', `${tx.fee} ${tx.asset}`],
    ['Confirmações', String(tx.confirmations)],
    ['Endereço', tx.address ?? '—'],
    ['Hash on-chain', tx.txHash ?? '—'],
  ];

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold text-foreground">Transação cripto</h1>
      <dl className="space-y-2 rounded-2xl border border-border bg-card p-4">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 text-sm">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-all text-right font-medium text-foreground">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
