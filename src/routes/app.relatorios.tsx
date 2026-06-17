import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { getRelatoriosFn } from "@/lib/api/relatorios.functions";

export const Route = createFileRoute("/app/relatorios")({
  head: () => ({ meta: [{ title: "Relatórios — LaranjaPay" }] }),
  loader: () => getRelatoriosFn(),
  component: Relatorios,
});

const GROUPS = ["Dia", "Semana", "Mês"] as const;

const yFmt = (v: number) => (v >= 1000 ? `R$ ${(v / 1000).toFixed(0)}k` : `R$ ${Math.round(v)}`);

// Fixed coordinate system; SVG scales to 100% of its container via viewBox.
const W = 640;
const H = 256;
const PAD = { top: 16, right: 16, bottom: 28, left: 52 };
const innerW = W - PAD.left - PAD.right;
const innerH = H - PAD.top - PAD.bottom;
const TICKS = 4;

function GroupedBars({ reportData }: { reportData: { dia: string; entradas: number; saidas: number }[] }) {
  const max = Math.max(...reportData.flatMap((d) => [d.entradas, d.saidas]), 1);
  const groupW = innerW / reportData.length;
  const barW = Math.min(20, groupW / 3);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label="Gráfico de entradas e saídas por dia">
      {Array.from({ length: TICKS + 1 }).map((_, i) => {
        const val = (max / TICKS) * i;
        const y = PAD.top + innerH - (val / max) * innerH;
        return (
          <g key={i}>
            <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
            <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize={11} fill="var(--muted-foreground)">{yFmt(val)}</text>
          </g>
        );
      })}
      {reportData.map((d, i) => {
        const cx = PAD.left + groupW * i + groupW / 2;
        const hE = (d.entradas / max) * innerH;
        const hS = (d.saidas / max) * innerH;
        return (
          <g key={d.dia}>
            <rect x={cx - barW - 2} y={PAD.top + innerH - hE} width={barW} height={hE} rx={3} fill="var(--success)" />
            <rect x={cx + 2} y={PAD.top + innerH - hS} width={barW} height={hS} rx={3} fill="var(--lp-orange)" />
            <text x={cx} y={H - 9} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">{d.dia}</text>
          </g>
        );
      })}
    </svg>
  );
}

function AreaLine({ saldoData }: { saldoData: { dia: string; saldo: number }[] }) {
  const max = Math.max(...saldoData.map((d) => d.saldo), 1);
  const stepX = innerW / (saldoData.length - 1);
  const pts = saldoData.map((d, i) => ({
    x: PAD.left + stepX * i,
    y: PAD.top + innerH - (d.saldo / max) * innerH,
    dia: d.dia,
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const area = `${line} L ${pts[pts.length - 1].x} ${PAD.top + innerH} L ${pts[0].x} ${PAD.top + innerH} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label="Gráfico de saldo ao longo do tempo">
      <defs>
        <linearGradient id="saldoFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--lp-orange-light)" stopOpacity={0.5} />
          <stop offset="100%" stopColor="var(--lp-orange-light)" stopOpacity={0} />
        </linearGradient>
      </defs>
      {Array.from({ length: TICKS + 1 }).map((_, i) => {
        const val = (max / TICKS) * i;
        const y = PAD.top + innerH - (val / max) * innerH;
        return (
          <g key={i}>
            <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
            <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize={11} fill="var(--muted-foreground)">{yFmt(val)}</text>
          </g>
        );
      })}
      <path d={area} fill="url(#saldoFill)" />
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p) => (
        <g key={p.dia}>
          <circle cx={p.x} cy={p.y} r={3.5} fill="var(--primary)" stroke="var(--card)" strokeWidth={2} />
          <text x={p.x} y={H - 9} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">{p.dia}</text>
        </g>
      ))}
    </svg>
  );
}

function Relatorios() {
  const { reportData, saldoData, summary: resumo } = Route.useLoaderData();
  const [group, setGroup] = useState<string>("Dia");

  const summary = [
    { label: "Volume movimentado", value: formatBRL(resumo.volume) },
    { label: "Taxas pagas", value: formatBRL(resumo.taxas) },
    { label: "Ticket médio", value: formatBRL(resumo.ticketMedio) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Agrupar por:</span>
          {GROUPS.map((g) => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                group === g ? "border-transparent bg-gradient-brand text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted",
              )}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {summary.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Entradas × Saídas</h2>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-success" /> Entradas</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-lp-orange" /> Saídas</span>
          </div>
        </div>
        <GroupedBars reportData={reportData} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-3 text-base font-semibold text-foreground">Saldo ao longo do tempo</h2>
        <AreaLine saldoData={saldoData} />
      </div>
    </div>
  );
}
