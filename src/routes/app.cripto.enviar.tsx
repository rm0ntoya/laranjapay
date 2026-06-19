import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestWithdrawFn, listWalletsFn } from '@/lib/api/crypto.functions';
import { getAsset, validateAddress } from '@/lib/crypto/assets';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';

export const Route = createFileRoute('/app/cripto/enviar')({ component: Enviar });

function Enviar() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['crypto-wallets'], queryFn: () => listWalletsFn() });
  const [sel, setSel] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const wallets = data?.wallets ?? [];
  const [asset, network] = sel.split(':');
  const assetDef = asset && network ? getAsset(asset, network) : undefined;
  const addressValid = assetDef ? validateAddress(address, assetDef) : false;

  const mut = useMutation({
    mutationFn: () => requestWithdrawFn({ data: { asset, network, address, amountHuman: amount } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['crypto-wallets'] }); navigate({ to: '/app/cripto' }); },
    onError: (e: any) => setError(e?.message ?? 'Falha ao enviar.'),
  });

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold text-foreground">Enviar cripto</h1>

      <select value={sel} onChange={(e) => { setSel(e.target.value); setError(null); }} className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground">
        <option value="">Selecione a carteira…</option>
        {wallets.map((w) => <option key={w.id} value={`${w.asset}:${w.network}`}>{w.label} — saldo {w.saldo}</option>)}
      </select>

      <div>
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Endereço de destino" className="h-11 w-full rounded-xl border border-border bg-background px-3 font-mono text-sm text-foreground" />
        {address && !addressValid && <p className="mt-1 text-xs text-destructive">Endereço inválido para a rede {network}.</p>}
      </div>

      <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Valor" inputMode="decimal" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground" />

      {error && <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <button
        disabled={!sel || !addressValid || !amount || mut.isPending}
        onClick={() => { setError(null); mut.mutate(); }}
        className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {mut.isPending ? <ButtonLoadingContent text="Enviando" /> : 'Enviar'}
      </button>
    </div>
  );
}
