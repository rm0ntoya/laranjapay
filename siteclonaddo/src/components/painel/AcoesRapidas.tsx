import { ArrowDownLeft, ArrowUpRight, Receipt, Link2, ArrowDownRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type Acao = { label: string; icon: LucideIcon; tint: string; primary?: boolean }

const acoes: Acao[] = [
  { label: 'Receber', icon: ArrowDownLeft, tint: 'bg-emerald-500/15 text-emerald-400' },
  { label: 'Enviar', icon: ArrowUpRight, tint: 'btn-brand text-white', primary: true },
  { label: 'Cobrar', icon: Receipt, tint: 'bg-[#ff6a00]/15 text-[#ff8a3d]' },
  { label: 'Link', icon: Link2, tint: 'bg-[#ffb566]/15 text-[#ffb566]' },
  { label: 'Sacar agora', icon: ArrowDownRight, tint: 'bg-emerald-500/15 text-emerald-400' },
]

export default function AcoesRapidas() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {acoes.map((a) => {
        const Icon = a.icon
        return (
          <button
            key={a.label}
            className="group flex min-h-[104px] flex-col items-start justify-between gap-5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 text-left backdrop-blur-xl transition-transform hover:-translate-y-0.5 active:scale-[0.96]"
          >
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${a.tint}`}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-white">{a.label}</span>
          </button>
        )
      })}
    </div>
  )
}
