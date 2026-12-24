import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Eye, EyeOff, ArrowUpRight, ArrowDownRight, Clock } from 'lucide-react'
import Dither from '../reactbits/Dither/Dither'
import ClientOnly from '../ClientOnly'
import { formatBRL } from '../painel-mock'
import { usePainelData } from '../painel-data'

const GRID_COLS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

export default function SaldoCard() {
  const [hidden, setHidden] = useState(false)
  const { saldoReais, carteiras, saldoPendenteCartao, variacaoDia } = usePainelData()
  // Breakdown por carteira só some quando há mais de 1 relevante — com 0 ou 1,
  // é redundante com o saldo total já exibido acima.
  const mostrarBreakdown = carteiras.length > 1
  const DeltaIcon = variacaoDia.direction === 'down' ? ArrowDownRight : ArrowUpRight
  const sinal = variacaoDia.direction === 'down' ? '−' : '+'
  const mask = 'R$ ••••••'

  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0b0704]/60 p-6 backdrop-blur-xl sm:p-7">
      <div className="pointer-events-none absolute inset-0 -z-10 opacity-40">
        <ClientOnly>
          <Dither
            waveColor={[0.9764705882352941, 0.45098039215686275, 0.08627450980392157]}
            disableAnimation={false}
            enableMouseInteraction={false}
            mouseRadius={0.3}
            colorNum={4}
            waveAmplitude={0.3}
            waveFrequency={3}
            waveSpeed={0.05}
          />
        </ClientOnly>
      </div>
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-[#0b0704]/40 via-transparent to-[#0b0704]/70" />

      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">Saldo disponível</p>
        <button
          onClick={() => setHidden((v) => !v)}
          aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
          className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.06] text-white/70 transition-[background-color,color,transform] duration-150 hover:bg-white/[0.12] hover:text-white active:scale-[0.96]"
        >
          {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      <p className="mt-2.5 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
        {hidden ? mask : formatBRL(saldoReais)}
      </p>

      <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums text-white/80">
        <DeltaIcon className="h-4 w-4 text-[#ff8a3d]" />
        {hidden ? '••• hoje' : `${sinal} ${formatBRL(Math.abs(variacaoDia.valor))} hoje (${sinal}${variacaoDia.pct.toFixed(1)}%)`}
      </p>

      {/* Saldo a liberar sempre visível: some quando é zero esconde o próprio conceito —
          o vendedor de cartão precisa saber que esse dinheiro existe e por que ainda não
          está disponível (liquidação na adquirente + prazo de liberação). */}
      <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3">
        <Clock className="h-4 w-4 shrink-0 text-[#ff8a3d]" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">Saldo a liberar</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums">
            {hidden ? 'R$ •••' : formatBRL(saldoPendenteCartao)}
          </p>
        </div>
        {saldoPendenteCartao > 0 && (
          <Link
            to="/app/vendas-cartao"
            className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            Ver vendas
          </Link>
        )}
      </div>
      {saldoPendenteCartao > 0 && (
        <p className="mt-1.5 text-[12px] text-white/35">
          Vendas no cartão aprovadas, aguardando liquidação e prazo de liberação.
        </p>
      )}

      {mostrarBreakdown && (
        <div className={`mt-5 grid gap-3 ${GRID_COLS[carteiras.length] ?? 'grid-cols-3'}`}>
          {carteiras.map((c) => (
            <div key={c.key} className="min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">{c.label}</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums">
                {hidden ? 'R$ •••' : formatBRL(c.saldo)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
