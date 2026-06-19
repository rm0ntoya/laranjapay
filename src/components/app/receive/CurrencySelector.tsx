import { useState, useMemo, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CryptoOption, CurrencyChoice, CurrencyKind } from './types';
import { FIAT_BRL } from './types';

// Cor de avatar por símbolo (fallback cinza). Mantém o visual "BSPay".
const ASSET_COLOR: Record<string, string> = {
  BTC: 'bg-[#F7931A]', ETH: 'bg-[#627EEA]', USDT: 'bg-[#26A17B]', USDC: 'bg-[#2775CA]',
  SOL: 'bg-[#14F195] text-black', BNB: 'bg-[#F3BA2F] text-black', POL: 'bg-[#8247E5]',
  TRX: 'bg-[#EF0027]', AVAX: 'bg-[#E84142]', BRL: 'bg-success',
};

function Avatar({ symbol }: { symbol: string }) {
  return (
    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white', ASSET_COLOR[symbol] ?? 'bg-muted text-foreground')}>
      {symbol.slice(0, 3)}
    </span>
  );
}

export function CurrencySelector({
  value,
  cryptoOptions,
  onChange,
}: {
  value: CurrencyChoice;
  cryptoOptions: CryptoOption[];
  onChange: (c: CurrencyChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<CurrencyKind>(value.kind);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const filteredCrypto = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cryptoOptions.filter((o) => !s || o.label.toLowerCase().includes(s) || o.symbol.toLowerCase().includes(s));
  }, [cryptoOptions, q]);

  const fiatMatches = !q.trim() || 'real brasileiro brl'.includes(q.trim().toLowerCase());

  const pick = (c: CurrencyChoice) => { onChange(c); setOpen(false); setQ(''); };

  return (
    <div className="relative" ref={ref}>
      <label className="mb-1.5 block text-sm font-medium text-foreground">Selecione a moeda</label>
      <button
        type="button"
        onClick={() => { setTab(value.kind); setOpen((v) => !v); }}
        className="flex h-14 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 text-left transition-colors hover:border-lp-orange-light/60"
      >
        <Avatar symbol={value.symbol} />
        <span className="flex-1 font-semibold text-foreground">{value.label}</span>
        <ChevronDown className={cn('h-5 w-5 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute z-50 mt-2 w-full overflow-hidden rounded-2xl border border-border bg-card shadow-elevated"
          >
            {/* Header: título + toggle Fiat/Crypto */}
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <span className="text-base font-bold text-foreground">Moeda</span>
              <div className="relative grid grid-cols-2 gap-1 rounded-full bg-muted/60 p-1 text-xs font-semibold">
                {(['fiat', 'crypto'] as CurrencyKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={cn('relative rounded-full px-3 py-1.5 transition-colors', tab === k ? 'text-primary-foreground' : 'text-muted-foreground')}
                  >
                    {tab === k && <motion.span layoutId="cur-tab" className="absolute inset-0 rounded-full bg-gradient-brand" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                    <span className="relative z-10">{k === 'fiat' ? 'Fiat' : 'Crypto'}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Busca */}
            <div className="px-3 pt-3">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3">
                <Search className="h-4 w-4 text-muted-foreground" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar moeda..."
                  className="h-10 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>
            </div>

            {/* Lista */}
            <div className="max-h-72 overflow-y-auto p-2">
              <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {tab === 'fiat' ? 'Moedas fiat' : 'Criptomoedas'}
              </p>
              {tab === 'fiat'
                ? (fiatMatches && (
                    <Row
                      avatar={<Avatar symbol="BRL" />}
                      title="Real brasileiro"
                      sub="BRL — PIX"
                      selected={value.kind === 'fiat'}
                      onClick={() => pick(FIAT_BRL)}
                    />
                  ))
                : filteredCrypto.map((o) => (
                    <Row
                      key={`${o.symbol}:${o.network}`}
                      avatar={<Avatar symbol={o.symbol} />}
                      title={o.label}
                      sub={`${o.symbol} — ${o.saldo} ${o.symbol}`}
                      selected={value.kind === 'crypto' && value.symbol === o.symbol && value.network === o.network}
                      onClick={() => pick({ kind: 'crypto', symbol: o.symbol, network: o.network, label: o.label })}
                    />
                  ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Row({ avatar, title, sub, selected, onClick }: { avatar: React.ReactNode; title: string; sub: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-muted/60', selected && 'bg-success/10')}
    >
      {avatar}
      <span className="flex-1">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
      <span className={cn('grid h-5 w-5 place-items-center rounded-full border', selected ? 'border-success bg-success text-white' : 'border-border')}>
        {selected && <Check className="h-3 w-3" />}
      </span>
    </button>
  );
}
