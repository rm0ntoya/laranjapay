import { cn } from '@/lib/utils';
import { getAsset, toBaseUnits, fromBaseUnits, quickAddFor } from '@/lib/crypto/assets';

/**
 * Input de valor cripto: display grande formatado + chips de incremento.
 * `value` e `onChange` em string humana (ex: "0.001"). Soma via base units (sem float).
 */
export function CryptoAmountInput({
  asset,
  network,
  value,
  onChange,
}: {
  asset: string;
  network: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const a = getAsset(asset, network);
  if (!a) return null;

  const display = (() => {
    const human = value.trim() === '' ? '0' : value;
    let base: bigint;
    try { base = toBaseUnits(human, a); } catch { base = 0n; }
    const full = fromBaseUnits(base, a);
    const [int, frac = ''] = full.split('.');
    return `${int},${frac.padEnd(a.decimals, '0')}`;
  })();

  const addChip = (inc: string) => {
    const cur = value.trim() === '' ? 0n : safeBase(value, asset, network);
    const next = cur + safeBase(inc, asset, network);
    onChange(fromBaseUnits(next, a));
  };

  return (
    <div className="space-y-3">
      <p className="text-center text-3xl font-extrabold tabular-nums tracking-tight text-foreground">
        {display} <span className="text-xl text-muted-foreground">{a.symbol}</span>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {quickAddFor(a).map((inc) => (
          <button
            key={inc}
            type="button"
            onClick={() => addChip(inc)}
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-lp-orange-light/60 hover:text-lp-orange"
          >
            + {inc} {a.symbol}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange('')}
          className={cn('rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground')}
        >
          limpar
        </button>
      </div>
    </div>
  );
}

function safeBase(human: string, asset: string, network: string): bigint {
  const a = getAsset(asset, network)!;
  try { return toBaseUnits(human, a); } catch { return 0n; }
}
