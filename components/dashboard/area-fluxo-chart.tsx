import { formatBRL } from '@/components/format';

export interface SeriePonto {
  periodo: string;
  entradasCents: number;
  saidasCents: number;
  saldoCents: number;
}

const H = 220;
const PAD = 24;

function path(values: number[], max: number, width: number): { line: string; area: string } {
  const n = values.length;
  const innerW = width - PAD * 2;
  const innerH = H - PAD * 2;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * innerW + PAD : width / 2);
  const y = (v: number) => H - PAD - (max > 0 ? (v / max) * innerH : 0);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`);
  const line = `M ${pts.join(' L ')}`;
  const area = `${line} L ${x(n - 1)},${H - PAD} L ${x(0)},${H - PAD} Z`;
  return { line, area };
}

export default function AreaFluxoChart({ serie }: { serie: SeriePonto[] }) {
  const width = 640;
  const max = Math.max(1, ...serie.flatMap((p) => [p.entradasCents, p.saidasCents]));
  const entradas = path(serie.map((p) => p.entradasCents), max, width);
  const saidas = path(serie.map((p) => p.saidasCents), max, width);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${H}`} className="h-56 w-full" role="img" aria-labelledby="fluxo-title" preserveAspectRatio="none">
        <title id="fluxo-title">Fluxo financeiro: entradas e saídas por dia</title>
        <defs>
          <linearGradient id="grad-entradas" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--success-600)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--success-600)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="grad-saidas" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--danger-600)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--danger-600)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={entradas.area} fill="url(#grad-entradas)" />
        <path d={saidas.area} fill="url(#grad-saidas)" />
        <path d={entradas.line} fill="none" stroke="var(--success-600)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <path d={saidas.line} fill="none" stroke="var(--danger-600)" strokeWidth={2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>

      <div className="mt-3 flex items-center gap-4 text-xs text-fg-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: 'var(--success-600)' }} />
          Entradas
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4" style={{ borderTop: '2px dashed var(--danger-600)' }} />
          Saídas
        </span>
      </div>

      <table className="sr-only">
        <caption>Entradas e saídas por dia</caption>
        <thead><tr><th scope="col">Dia</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr></thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}>
              <td>{p.periodo}</td><td>{formatBRL(p.entradasCents)}</td><td>{formatBRL(p.saidasCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
