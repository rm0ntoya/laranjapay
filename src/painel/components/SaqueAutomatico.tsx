import { Zap } from 'lucide-react'
import { formatBRL } from '../painel-mock'
import { usePainelData } from '../painel-data'

export default function SaqueAutomatico() {
  const aw = usePainelData().autoWithdraw
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/[0.08] bg-black/40 px-5 py-4 backdrop-blur-xl">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
        <Zap className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-white">Saque automático</p>
          <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${aw.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/50'}`}>
            {aw.enabled ? 'Ativo' : 'Inativo'}
          </span>
        </div>
        <p className="text-[13px] text-white/55">
          {aw.enabled
            ? `Saca automaticamente ao atingir ${formatBRL(aw.thresholdReais)} · ${aw.chavePix}`
            : 'Configure pra sacar sozinho quando bater o valor.'}
        </p>
      </div>
      <button className="shrink-0 rounded-xl border border-white/[0.14] px-4 py-2 font-mono text-[12px] uppercase tracking-[0.08em] text-white/85 transition-[color,border-color,transform] duration-150 hover:border-white/[0.3] hover:text-white active:scale-[0.96]">
        Ajustar
      </button>
    </div>
  )
}
