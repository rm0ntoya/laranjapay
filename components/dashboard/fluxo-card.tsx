'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import AreaFluxoChart, { type SeriePonto } from './area-fluxo-chart';

const RANGES = [
  { label: '7d', dias: 7 },
  { label: '30d', dias: 30 },
  { label: '90d', dias: 90 },
] as const;

function isoDaysAgo(dias: number): string {
  return new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString().slice(0, 10);
}
function isoHoje(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function FluxoCard() {
  const [dias, setDias] = useState<number>(30);
  const [serie, setSerie] = useState<SeriePonto[] | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    setSerie(null);
    setErro(false);
    const qs = new URLSearchParams({ agrupamento: 'dia', de: isoDaysAgo(dias), ate: isoHoje() });
    fetch(`/api/relatorios?${qs}`)
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((j) => { if (vivo) setSerie(j.serie ?? []); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [dias]);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold">Fluxo financeiro</CardTitle>
        <div className="flex gap-1 rounded-md bg-surface-2 p-0.5">
          {RANGES.map((rg) => (
            <button
              key={rg.label}
              type="button"
              onClick={() => setDias(rg.dias)}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                dias === rg.dias ? 'bg-card text-foreground shadow-xs' : 'text-fg-muted hover:text-foreground',
              )}
            >
              {rg.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {erro && <p className="py-12 text-center text-sm text-fg-muted">Não foi possível carregar o gráfico.</p>}
        {!erro && !serie && <div className="h-56 animate-pulse rounded-md bg-surface-2" />}
        {!erro && serie && serie.length === 0 && (
          <p className="py-12 text-center text-sm text-fg-muted">Sem movimentação no período.</p>
        )}
        {!erro && serie && serie.length > 0 && <AreaFluxoChart serie={serie} />}
      </CardContent>
    </Card>
  );
}
