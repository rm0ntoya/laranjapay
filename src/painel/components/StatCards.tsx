import { ArrowDownLeft, ArrowUpRight, Receipt, Percent } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatBRL } from '../painel-mock'
import { usePainelData } from '../painel-data'

export default function StatCards() {
  const s = usePainelData().statsHoje
  const cards: { label: string; value: string; sub: string; icon: LucideIcon }[] = [
    { label: 'Recebido hoje', value: formatBRL(s.recebidoHoje), sub: 'Cash-in de hoje', icon: ArrowDownLeft },
    { label: 'Enviado hoje', value: formatBRL(s.enviadoHoje), sub: 'Cash-out de hoje', icon: ArrowUpRight },
    { label: 'Cobranças pendentes', value: String(s.cobrancasPendentes), sub: 'Aguardando pagamento', icon: Receipt },
    { label: 'Taxa média', value: `${s.taxaMediaPct.toFixed(2)}%`, sub: 'Últimos 30 dias', icon: Percent },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => {
        const Icon = c.icon
        return (
          <div key={c.label} className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">{c.label}</p>
              <Icon className="h-4 w-4 text-white/30" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">{c.value}</p>
            <p className="mt-0.5 text-[12px] text-white/40">{c.sub}</p>
          </div>
        )
      })}
    </div>
  )
}
