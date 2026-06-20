import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Copy, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { listAssets } from '@/lib/crypto/assets';
import { requestDepositFn, requestCryptoChargeFn } from '@/lib/api/crypto.functions';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';
import { CryptoAmountInput } from './CryptoAmountInput';

type Tipo = 'fixa' | 'cobranca';

export function CryptoReceiveForm({ asset, network }: { asset: string; network: string }) {
  const networks = useMemo(() => listAssets().filter((a) => a.symbol === asset).map((a) => a.network), [asset]);
  const [net, setNet] = useState(network);
  useEffect(() => setNet(network), [network, asset]);

  const [tipo, setTipo] = useState<Tipo>('fixa');
  const [amount, setAmount] = useState('');
  const [descricao, setDescricao] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ address: string; amountHuman?: string } | null>(null);
  const [qr, setQr] = useState('');

  useEffect(() => {
    if (!result?.address) { setQr(''); return; }
    let cancel = false;
    QRCode.toDataURL(result.address, { margin: 1, width: 220 }).then((u) => !cancel && setQr(u)).catch(() => !cancel && setQr(''));
    return () => { cancel = true; };
  }, [result]);

  const gerar = async () => {
    setError('');
    if (tipo === 'cobranca' && (!amount || Number(amount) <= 0)) { setError('Informe um valor.'); return; }
    setLoading(true);
    try {
      if (tipo === 'fixa') {
        const r = await requestDepositFn({ data: { asset, network: net } });
        if (!r.depositAddress) throw new Error('empty');
        setResult({ address: r.depositAddress });
      } else {
        const r = await requestCryptoChargeFn({ data: { asset, network: net, amountHuman: amount, descricao: descricao || undefined } });
        if (!r.address) throw new Error('empty');
        setResult({ address: r.address, amountHuman: r.amountHuman });
      }
    } catch (err: any) {
      const raw = String(err?.message ?? err ?? '');
      if (raw.includes('NOT_VERIFIED') || /verifique seu email/i.test(raw)) {
        setError('Verifique seu email e documentos para gerar endereços cripto.');
      } else if (raw === 'empty' || /não retornou endereço/i.test(raw)) {
        setError('A BSPay não retornou endereço para esta moeda/rede. Confirme que cripto está habilitado na sua conta BSPay.');
      } else {
        setError(raw ? `Falha ao gerar: ${raw.slice(0, 180)}` : 'Não foi possível gerar o endereço.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-4 text-center">
        {result.amountHuman && (
          <p className="text-2xl font-extrabold tabular-nums text-foreground">{result.amountHuman} <span className="text-base text-muted-foreground">{asset}</span></p>
        )}
        <div className="flex justify-center">
          {qr ? <div className="rounded-2xl border border-border bg-white p-4"><img src={qr} width={220} height={220} alt="QR" /></div> : <div className="h-[252px]" />}
        </div>
        <div className="text-left">
          <p className="mb-1.5 text-sm font-medium text-foreground">Endereço ({net})</p>
          <div className="flex items-stretch gap-2">
            <p className="min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">{result.address}</p>
            <button onClick={() => { navigator.clipboard?.writeText(result.address); toast.success('Endereço copiado!'); }} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground">
              <Copy className="h-4 w-4" /> Copiar
            </button>
          </div>
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-warning/15 p-3 text-left text-xs text-warning-foreground">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Envie apenas <b>{asset}</b> pela rede <b>{net}</b>. Outra rede = perda do valor.</span>
        </div>
        <button onClick={() => setResult(null)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Gerar outro</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Rede */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">Rede</label>
        {networks.length <= 1 ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-3 text-sm font-semibold text-foreground">
            {net} <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">{asset}</span>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {networks.map((n) => (
              <button key={n} type="button" onClick={() => setNet(n)} className={cn('rounded-xl border px-3 py-2 text-sm font-medium transition-colors', n === net ? 'border-lp-orange-light bg-success/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground')}>{n}</button>
            ))}
          </div>
        )}
      </div>

      {/* Tipo de recebimento */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">Tipo de recebimento</label>
        <div className="grid grid-cols-2 gap-1 rounded-full border border-border bg-muted/50 p-1">
          {(['fixa', 'cobranca'] as Tipo[]).map((t) => (
            <button key={t} type="button" onClick={() => setTipo(t)} className={cn('relative rounded-full py-2 text-sm font-semibold transition-colors', tipo === t ? 'text-primary-foreground' : 'text-muted-foreground')}>
              {tipo === t && <motion.span layoutId="tipo-pill" className="absolute inset-0 rounded-full bg-gradient-brand" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative z-10">{t === 'fixa' ? 'Carteira fixa' : 'Cobrança'}</span>
            </button>
          ))}
        </div>
      </div>

      {tipo === 'cobranca' && (
        <>
          <CryptoAmountInput asset={asset} network={net} value={amount} onChange={setAmount} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Descrição</label>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Do que se trata?" className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" />
          </div>
        </>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <button onClick={gerar} disabled={loading} className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70">
        {loading ? <ButtonLoadingContent text="Gerando" /> : tipo === 'fixa' ? 'Gerar pagamento' : 'Gerar cobrança'}
      </button>
    </div>
  );
}
