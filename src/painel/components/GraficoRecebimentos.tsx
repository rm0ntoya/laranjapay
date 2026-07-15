import { useMemo, useState } from 'react'
import { formatBRL, type TrendPoint } from '../painel-mock'
import { usePainelData } from '../painel-data'

const W = 720
const H = 240
const PAD = { top: 16, right: 8, bottom: 24, left: 8 }

function buildPaths(points: TrendPoint[]) {
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const max = Math.max(...points.map((p) => p.value), 1)
  const stepX = innerW / Math.max(points.length - 1, 1)
  const coords = points.map((p, i) => {
    const x = PAD.left + i * stepX
    const y = PAD.top + innerH - (p.value / max) * innerH
    return [x, y] as const
  })
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L ${coords[coords.length - 1][0].toFixed(1)} ${PAD.top + innerH} L ${coords[0][0].toFixed(1)} ${PAD.top + innerH} Z`
  return { line, area, max }
}

export default function GraficoRecebimentos() {
  const [range, setRange] = useState<'7' | '30'>('7')
  const { trend } = usePainelData()
  const points = range === '7' ? trend.d7 : trend.d30
  const { line, area, max } = useMemo(() => buildPaths(points), [points])
  const total = points.reduce((s, p) => s + p.value, 0)

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Recebimentos</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatBRL(total)}</p>
          <p className="text-[12px] tabular-nums text-white/40">no período · pico {formatBRL(max)}</p>
        </div>
        <div className="flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {(['7', '30'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 font-mono text-[12px] uppercase tracking-[0.06em] transition-colors ${
                range === r ? 'bg-white text-black' : 'text-white/50 hover:text-white'
              }`}
            >
              {r} dias
            </button>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" preserveAspectRatio="none">
        <defs>
          <linearGradient id="grad-receb" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={PAD.left}
            x2={W - PAD.right}
            y1={PAD.top + (H - PAD.top - PAD.bottom) * f}
            y2={PAD.top + (H - PAD.top - PAD.bottom) * f}
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="1"
          />
        ))}
        <path d={area} fill="url(#grad-receb)" />
        <path d={line} fill="none" stroke="#ff8a3d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}
