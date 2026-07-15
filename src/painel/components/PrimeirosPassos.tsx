import { Check } from 'lucide-react'
import { usePainelData } from '../painel-data'

export default function PrimeirosPassos() {
  const passos = usePainelData().primeirosPassos
  const feitos = passos.filter((p) => p.done).length
  if (feitos === passos.length) return null

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Primeiros passos</p>
        <span className="font-mono text-[12px] tabular-nums text-white/50">{feitos}/{passos.length}</span>
      </div>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {passos.map((p) => (
          <div
            key={p.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
              p.done ? 'border-white/[0.05] bg-white/[0.02]' : 'border-[#ff6a00]/20 bg-[#ff6a00]/[0.05]'
            }`}
          >
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${p.done ? 'bg-emerald-500/20 text-emerald-400' : 'border border-white/20 text-transparent'}`}>
              <Check className="h-3.5 w-3.5" />
            </span>
            <span className={`text-sm ${p.done ? 'text-white/40 line-through' : 'font-medium text-white'}`}>{p.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
