import { useRef, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'motion/react'
import { Eye, EyeOff, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import Dither from '../reactbits/Dither/Dither'
import { painelMock, formatBRL } from '../../lib/painel-mock'

const carteiras = [
  { key: 'principal', label: 'PIX Principal' },
  { key: 'plus', label: 'PIX Plus' },
] as const

const TILT_AMPLITUDE = 6
const TILT_SCALE = 1.015
const springValues = { damping: 30, stiffness: 100, mass: 2 }

export default function SaldoCard() {
  const [hidden, setHidden] = useState(false)
  const { saldoReais, saldoPorCarteira, saldoPendenteCartao, variacaoDia } = painelMock
  const DeltaIcon = variacaoDia.direction === 'down' ? ArrowDownRight : ArrowUpRight
  const sinal = variacaoDia.direction === 'down' ? '−' : '+'
  const mask = 'R$ ••••••'

  const ref = useRef<HTMLDivElement>(null)
  const rotateX = useSpring(useMotionValue(0), springValues)
  const rotateY = useSpring(useMotionValue(0), springValues)
  const scale = useSpring(1, springValues)

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const offsetX = e.clientX - rect.left - rect.width / 2
    const offsetY = e.clientY - rect.top - rect.height / 2
    rotateX.set((offsetY / (rect.height / 2)) * -TILT_AMPLITUDE)
    rotateY.set((offsetX / (rect.width / 2)) * TILT_AMPLITUDE)
  }

  function handleMouseEnter() {
    scale.set(TILT_SCALE)
  }

  function handleMouseLeave() {
    rotateX.set(0)
    rotateY.set(0)
    scale.set(1)
  }

  return (
    <div style={{ perspective: 1000 }}>
      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, scale, transformStyle: 'preserve-3d' }}
        className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0b0704]/60 p-6 backdrop-blur-xl sm:p-7"
      >
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-40">
          <Dither
            waveColor={[0.9764705882352941, 0.45098039215686275, 0.08627450980392157]}
            disableAnimation={false}
            enableMouseInteraction={true}
            mouseRadius={0.3}
            colorNum={4}
            waveAmplitude={0.3}
            waveFrequency={3}
            waveSpeed={0.05}
          />
        </div>
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-[#0b0704]/40 via-transparent to-[#0b0704]/70" />

        <div className="flex items-center justify-between" style={{ transform: 'translateZ(20px)' }}>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">Saldo disponível</p>
          <button
            onClick={() => setHidden((v) => !v)}
            aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.06] text-white/70 transition-[background-color,color,transform] duration-150 hover:bg-white/[0.12] hover:text-white active:scale-[0.96]"
          >
            {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <p
          className="mt-2.5 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl"
          style={{ transform: 'translateZ(36px)' }}
        >
          {hidden ? mask : formatBRL(saldoReais)}
        </p>

        <p
          className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums text-white/80"
          style={{ transform: 'translateZ(28px)' }}
        >
          <DeltaIcon className="h-4 w-4 text-[#ff8a3d]" />
          {hidden ? '••• hoje' : `${sinal} ${formatBRL(Math.abs(variacaoDia.valor))} hoje (${sinal}${variacaoDia.pct.toFixed(1)}%)`}
        </p>

        {saldoPendenteCartao > 0 && (
          <p className="mt-1 text-[13px] tabular-nums text-white/50" style={{ transform: 'translateZ(20px)' }}>
            + {hidden ? 'R$ •••' : formatBRL(saldoPendenteCartao)} pendente (cartão em liberação)
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3" style={{ transform: 'translateZ(20px)' }}>
          {carteiras.map((c) => (
            <div key={c.key} className="min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">{c.label}</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums">
                {hidden ? 'R$ •••' : formatBRL(saldoPorCarteira[c.key])}
              </p>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  )
}
