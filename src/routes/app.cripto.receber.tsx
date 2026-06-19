import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { requestDepositFn, listWalletsFn } from '@/lib/api/crypto.functions';
import { BrandLoader } from '@/components/ui/brand-loader';

export const Route = createFileRoute('/app/cripto/receber')({ component: Receber });

function Receber() {
  const { data } = useQuery({ queryKey: ['crypto-assets'], queryFn: () => listWalletsFn() });
  const [sel, setSel] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: async (key: string) => {
      const [asset, network] = key.split(':');
      return requestDepositFn({ data: { asset, network } });
    },
    onSuccess: async (r) => {
      setAddress(r.depositAddress);
      setQr(await QRCode.toDataURL(r.depositAddress, { margin: 1, width: 220 }));
    },
  });

  const assets = data?.assets ?? [];

  return (
    <div className="mx-auto max-w-md space-y-5 p-4">
      <h1 className="text-2xl font-bold text-foreground">Receber cripto</h1>

      <select
        value={sel}
        onChange={(e) => { setSel(e.target.value); setQr(null); setAddress(null); if (e.target.value) mut.mutate(e.target.value); }}
        className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground"
      >
        <option value="">Selecione o ativo e a rede…</option>
        {assets.map((a) => <option key={`${a.symbol}:${a.network}`} value={`${a.symbol}:${a.network}`}>{a.label}</option>)}
      </select>

      {mut.isPending && <div className="flex justify-center py-8"><BrandLoader /></div>}

      {address && qr && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
          <img src={qr} alt="QR do endereço" className="mx-auto rounded-lg" />
          <div>
            <p className="text-xs text-muted-foreground">Endereço de depósito</p>
            <p className="break-all font-mono text-sm text-foreground">{address}</p>
          </div>
          <button onClick={() => navigator.clipboard.writeText(address)} className="w-full rounded-xl bg-gradient-brand py-2.5 text-sm font-semibold text-primary-foreground">Copiar endereço</button>
          <p className="text-xs text-amber-500">Envie apenas {sel.split(':')[0]} pela rede {sel.split(':')[1]}. Outra rede = perda do valor.</p>
        </div>
      )}
    </div>
  );
}
