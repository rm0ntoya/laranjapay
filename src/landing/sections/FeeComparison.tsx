import { useMemo, useState } from 'react'
import Silk from '../components/Silk'
import ClientOnly from '../ClientOnly'

const LARANJAPAY_RATE = 0.02
const SIGIL_RATE = 0.08

function formatBRL(n: number): string {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
}

function parseInput(raw: string): number {
  const cleaned = raw.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')
  const n = parseFloat(cleaned)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export default function FeeComparison() {
  const [raw, setRaw] = useState('10.000')
  const amount = useMemo(() => parseInput(raw), [raw])

  const laranjaFee = amount * LARANJAPAY_RATE
  const sigilFee = amount * SIGIL_RATE
  const laranjaNet = amount - laranjaFee
  const sigilNet = amount - sigilFee
  const savings = sigilFee - laranjaFee

  const milhaoSavings = 1_000_000 * SIGIL_RATE - 1_000_000 * LARANJAPAY_RATE

  return (
    <section className="relative h-screen overflow-hidden">
      <div className="absolute inset-0">
        <ClientOnly>
          <Silk speed={4} scale={0.8} color="#F97316" noiseIntensity={1.3} rotation={0.3} />
        </ClientOnly>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050505] via-transparent to-[#050505]" />
      <div className="pointer-events-none absolute inset-0 bg-black/25" />

      <div className="relative flex h-full flex-col items-center justify-center gap-6 px-6 py-24 lg:px-14">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.15] bg-black/40 px-3.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/80 backdrop-blur-md">
            Taxas
          </span>
          <h2 className="mt-4 text-3xl font-medium leading-[1.1] tracking-tight text-white md:text-5xl">
            Quanto você paga de taxa hoje?
          </h2>
          <p className="mx-auto mt-2.5 max-w-md text-sm text-white/60 md:text-base">
            Digita um valor e compara. A conta é simples, a diferença não.
          </p>
        </div>

        <div className="w-full max-w-xs">
          <div className="flex items-center gap-2 rounded-2xl border border-white/[0.12] bg-black/40 px-4 py-3 backdrop-blur-xl">
            <span className="font-mono text-lg text-white/40">R$</span>
            <input
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              inputMode="decimal"
              className="w-full bg-transparent text-center font-mono text-xl font-medium text-white outline-none"
            />
          </div>
        </div>

        <div className="grid w-full max-w-xl grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#ff6a00]/30 bg-black/40 p-4 backdrop-blur-xl md:p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#ff8a3d]">LaranjaPay</span>
              <span className="rounded-md bg-[#ff6a00]/20 px-1.5 py-0.5 font-mono text-[10px] text-[#ff8a3d]">2%</span>
            </div>
            <p className="mt-3 font-mono text-2xl font-medium text-white md:text-3xl">{formatBRL(laranjaFee)}</p>
            <p className="mt-0.5 text-xs text-white/45">taxa · recebe {formatBRL(laranjaNet)}</p>
            <p className="mt-2 text-[11.5px] text-white/40">Saque na hora, sem trava.</p>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 opacity-75 backdrop-blur-xl md:p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">Sigil</span>
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/60">8%</span>
            </div>
            <p className="mt-3 font-mono text-2xl font-medium text-white/70 md:text-3xl">{formatBRL(sigilFee)}</p>
            <p className="mt-0.5 text-xs text-white/40">taxa · recebe {formatBRL(sigilNet)}</p>
            <p className="mt-2 text-[11.5px] text-white/35">Saque trava por dias.</p>
          </div>
        </div>

        <p className="font-mono text-[13px] uppercase tracking-[0.08em] text-white/60">
          Nesse valor, você economiza <span className="text-white">{formatBRL(savings)}</span>
        </p>

        <div className="mt-1 flex items-center gap-3 rounded-full border border-white/[0.1] bg-black/40 px-5 py-2.5 backdrop-blur-xl">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-white/50">Em R$ 1.000.000 de faturamento</span>
          <span className="h-3 w-px bg-white/15" />
          <span className="font-mono text-sm font-medium text-white">{formatBRL(milhaoSavings)} de economia</span>
        </div>
      </div>
    </section>
  )
}
