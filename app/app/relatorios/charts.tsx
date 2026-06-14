import { formatBRL } from '@/src/domain/money';

export interface SeriePonto {
  periodo: string;
  entradasCents: number;
  saidasCents: number;
  saldoCents: number;
}

const CHART_HEIGHT = 160;
const BAR_GROUP_WIDTH = 32;
const BAR_WIDTH = 12;
const AXIS_PADDING = 20;

export function EntradasSaidasChart({ serie }: { serie: SeriePonto[] }) {
  const max = Math.max(1, ...serie.flatMap((p) => [p.entradasCents, p.saidasCents]));
  const width = Math.max(serie.length * BAR_GROUP_WIDTH, 320);
  const usableHeight = CHART_HEIGHT - AXIS_PADDING;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${CHART_HEIGHT}`} className="h-40 w-full" role="img" aria-labelledby="entradas-saidas-title">
        <title id="entradas-saidas-title">Entradas e saídas por período</title>
        {serie.map((p, i) => {
          const x = i * BAR_GROUP_WIDTH;
          const hEntrada = (p.entradasCents / max) * usableHeight;
          const hSaida = (p.saidasCents / max) * usableHeight;
          return (
            <g key={p.periodo}>
              <rect x={x + 2} y={CHART_HEIGHT - AXIS_PADDING - hEntrada} width={BAR_WIDTH} height={hEntrada} fill="var(--success-600)" />
              <rect x={x + 2 + BAR_WIDTH + 2} y={CHART_HEIGHT - AXIS_PADDING - hSaida} width={BAR_WIDTH} height={hSaida} fill="var(--danger-600)" />
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span aria-hidden className="inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--success-600)' }} />
          Entradas
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden className="inline-block size-2 rounded-full" style={{ backgroundColor: 'var(--danger-600)' }} />
          Saídas
        </span>
      </div>
      <table className="sr-only">
        <caption>Entradas e saídas por período</caption>
        <thead>
          <tr><th scope="col">Período</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr>
        </thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}>
              <td>{p.periodo}</td>
              <td>{formatBRL(p.entradasCents)}</td>
              <td>{formatBRL(p.saidasCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SaldoChart({ serie }: { serie: SeriePonto[] }) {
  const values = serie.map((p) => p.saldoCents);
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const width = Math.max(serie.length * 24, 320);
  const height = 120;
  const padding = 8;

  const points = serie.map((p, i) => {
    const x = serie.length > 1 ? (i / (serie.length - 1)) * (width - padding * 2) + padding : width / 2;
    const y = height - padding - ((p.saldoCents - min) / range) * (height - padding * 2);
    return `${x},${y}`;
  }).join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-32 w-full" role="img" aria-labelledby="saldo-title">
        <title id="saldo-title">Saldo ao longo do tempo</title>
        <polyline points={points} fill="none" stroke="var(--mint-600)" strokeWidth={2} />
      </svg>
      <table className="sr-only">
        <caption>Saldo ao longo do tempo</caption>
        <thead><tr><th scope="col">Período</th><th scope="col">Saldo</th></tr></thead>
        <tbody>
          {serie.map((p) => (
            <tr key={p.periodo}><td>{p.periodo}</td><td>{formatBRL(p.saldoCents)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
