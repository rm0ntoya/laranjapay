import { formatBRL } from '../painel-mock'
import { usePainelData } from '../painel-data'

export default function TopVendedores() {
  const { topVendedores } = usePainelData()
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Top vendedores</p>
      <div className="mt-4 space-y-1">
        {topVendedores.map((v) => {
          const eu = v.nome === 'Você'
          return (
            <div
              key={v.pos}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${eu ? 'border border-[#ff6a00]/25 bg-[#ff6a00]/[0.06]' : ''}`}
            >
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-[12px] font-semibold ${
                v.pos === 1 ? 'bg-[#ffb566]/20 text-[#ffb566]' : 'bg-white/[0.05] text-white/50'
              }`}>
                {v.pos}
              </span>
              <span className={`flex-1 truncate text-sm ${eu ? 'font-semibold text-white' : 'font-medium text-white/80'}`}>{v.nome}</span>
              <span className="font-mono text-[13px] tabular-nums text-white/60">{formatBRL(v.valor)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
