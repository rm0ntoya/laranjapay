import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Workflow, Plus, ChevronRight, Layers, CheckCircle2, FileEdit } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { getFunis, subscribe, criarFunil, type FunilStatus } from '../lib/fluxos-store'

const STATUS_LABEL: Record<FunilStatus, string> = { draft: 'Rascunho', active: 'Ativo', paused: 'Pausado', archived: 'Arquivado' }
const STATUS_CLASS: Record<FunilStatus, string> = {
  draft: 'bg-white/[0.08] text-white/45',
  active: 'bg-emerald-500/15 text-emerald-400',
  paused: 'bg-[#ffb566]/15 text-[#ffb566]',
  archived: 'bg-white/[0.05] text-white/30',
}

export default function MeusFluxosPage() {
  const funis = useSyncExternalStore(subscribe, getFunis)
  const [nome, setNome] = useState('')

  const totalFunnels = funis.length
  const activeFunnels = funis.filter((f) => f.status === 'active').length
  const draftFunnels = funis.filter((f) => f.status === 'draft').length

  function criar() {
    if (!nome.trim()) return
    criarFunil(nome.trim())
    setNome('')
  }

  return (
    <PainelShell title="Meus Fluxos">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Automação</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Meus Fluxos</h2>
          <p className="mt-1.5 text-sm text-white/55">
            Monte a jornada de venda completa do seu bot no Telegram: boas-vindas, planos, cobrança PIX e entrega automática.
          </p>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/bobo-da-corte.png"
            alt="Pintura de um bobo da corte sentado sozinho à mesa, em tons de laranja"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Venda no automático</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Um funil, zero atendimento manual</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Boas-vindas, planos, upsell, cobrança e entrega — tudo rodando sozinho dentro do seu bot.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <Layers className="h-3 w-3" /> Total de funis
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-white">{totalFunnels}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <CheckCircle2 className="h-3 w-3" /> Ativos
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-400">{activeFunnels}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <FileEdit className="h-3 w-3" /> Rascunhos
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-white/60">{draftFunnels}</p>
          </div>
        </div>

        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <div className="mb-4 flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#ff8a3d]" />
            <h3 className="text-sm font-semibold text-white">Novo funil</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome do funil</label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && criar()}
                placeholder="Ex.: Funil VIP"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
            <button
              onClick={criar}
              disabled={!nome.trim()}
              className="btn-brand flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Plus className="h-4 w-4" /> Criar funil
            </button>
          </div>
        </div>

        {funis.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
            <Workflow className="mx-auto h-8 w-8 text-white/20" />
            <p className="mt-3 text-sm font-medium text-white/60">Nenhum funil ainda</p>
            <p className="mt-1 text-[13px] text-white/35">Crie seu primeiro funil acima.</p>
          </div>
        ) : (
          <div className="grid gap-2.5">
            {funis.map((f) => (
              <Link
                key={f.id}
                to={`/painel/meus-fluxos/${f.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/[0.15]"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                      f.status === 'active' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/45'
                    }`}
                  >
                    <Workflow className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-white/90">{f.name}</p>
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${STATUS_CLASS[f.status]}`}>
                        {STATUS_LABEL[f.status]}
                      </span>
                    </div>
                    <p className="text-[13px] text-white/45">{f.plansCount} plano{f.plansCount === 1 ? '' : 's'} configurado{f.plansCount === 1 ? '' : 's'}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </PainelShell>
  )
}
