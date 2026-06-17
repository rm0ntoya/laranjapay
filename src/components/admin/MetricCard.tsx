import type { ReactNode } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

export function MetricCard({ label, value, variacaoPct, icon }: {
  label: string; value: string; variacaoPct?: number | null; icon?: ReactNode;
}) {
  const up = (variacaoPct ?? 0) >= 0;
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}<span className="text-xs">{label}</span>
      </div>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
      {variacaoPct != null && (
        <p className={`mt-1 flex items-center gap-1 text-xs ${up ? 'text-emerald-600' : 'text-destructive'}`}>
          {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {Math.abs(variacaoPct)}% vs período anterior
        </p>
      )}
    </div>
  );
}
