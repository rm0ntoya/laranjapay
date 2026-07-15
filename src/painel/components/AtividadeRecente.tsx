import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { formatBRL } from '../painel-mock'
import { usePainelData } from '../painel-data'

const statusLabel: Record<string, { txt: string; cls: string }> = {
  concluido: { txt: 'Concluído', cls: 'text-emerald-400' },
  pendente: { txt: 'Pendente', cls: 'text-[#ffb566]' },
  falhou: { txt: 'Falhou', cls: 'text-red-400' },
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export default function AtividadeRecente() {
  const txs = usePainelData().transacoes
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Atividade recente</p>
        <button className="font-mono text-[12px] uppercase tracking-[0.06em] text-[#ff8a3d] hover:underline">Ver tudo</button>
      </div>
      <div className="divide-y divide-white/[0.05]">
        {txs.map((t) => {
          const entrada = t.tipo === 'cash_in'
          const Icon = entrada ? ArrowDownLeft : ArrowUpRight
          const st = statusLabel[t.status]
          return (
            <div key={t.id} className="flex items-center gap-3 py-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${entrada ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/60'}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">{t.contraparte}</p>
                <p className="truncate text-[12px] text-white/40">{t.descricao} · {hora(t.data)}</p>
              </div>
              <div className="text-right">
                <p className={`text-sm font-semibold tabular-nums ${entrada ? 'text-emerald-400' : 'text-white'}`}>
                  {entrada ? '+' : '−'} {formatBRL(t.valor)}
                </p>
                <p className={`font-mono text-[10px] uppercase tracking-[0.08em] ${st.cls}`}>{st.txt}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
