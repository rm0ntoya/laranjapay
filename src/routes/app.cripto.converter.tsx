import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { convertQuoteFn, convertExecuteFn, listWalletsFn } from '@/lib/api/crypto.functions';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';

export const Route = createFileRoute('/app/cripto/converter')({ component: Converter });

function Converter() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['crypto-wallets'], queryFn: () => listWalletsFn() });
  const [sel, setSel] = useState('');
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<{ toAmount: string; rate: string; fee: string } | null>(null);

  const wallets = data?.wallets ?? [];
  const [fromAsset, fromNetwork] = sel.split(':');

  const quoteMut = useMutation({
    mutationFn: () => convertQuoteFn({ data: { fromAsset, fromNetwork, toCurrency: 'BRL', amountHuman: amount } }),
    onSuccess: (q) => setQuote({ toAmount: q.toAmount, rate: q.rate, fee: q.fee }),
  });

  const execMut = useMutation({
    mutationFn: () => convertExecuteFn({ data: { fromAsset, fromNetwork, toCurrency: 'BRL', amountHuman: amount } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['crypto-wallets'] }); navigate({ to: '/app/cripto' }); },
  });

  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-bold text-foreground">Converter para BRL</h1>

      <select value={sel} onChange={(e) => { setSel(e.target.value); setQuote(null); }} className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground">
        <option value="">Selecione a carteira…</option>
        {wallets.map((w) => <option key={w.id} value={`${w.asset}:${w.network}`}>{w.label} — saldo {w.saldo}</option>)}
      </select>

      <input value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, '')); setQuote(null); }} placeholder={`Valor em ${fromAsset || 'cripto'}`} inputMode="decimal" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground" />

      {!quote ? (
        <button disabled={!sel || !amount || quoteMut.isPending} onClick={() => quoteMut.mutate()} className="flex h-11 w-full items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground disabled:opacity-60">
          {quoteMut.isPending ? <ButtonLoadingContent text="Cotando" /> : 'Ver cotação'}
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Você recebe</span><span className="font-bold text-foreground">R$ {quote.toAmount}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Taxa de câmbio</span><span className="text-foreground">{quote.rate}</span></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Taxa</span><span className="text-foreground">{quote.fee}</span></div>
          <button disabled={execMut.isPending} onClick={() => execMut.mutate()} className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {execMut.isPending ? <ButtonLoadingContent text="Convertendo" /> : 'Confirmar conversão'}
          </button>
        </div>
      )}
    </div>
  );
}
