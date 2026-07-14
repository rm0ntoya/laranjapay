import { useState, useMemo } from 'react'
import {
  TrendingUp, TrendingDown, Receipt, Wallet, Hash, MousePointerClick, Percent,
  ShoppingCart, Link2, Mail, MessageCircle, Trophy,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type Periodo = '7' | '30' | '90'

const FATOR: Record<Periodo, number> = { '7': 0.26, '30': 1, '90': 2.7 }

const BASE = {
  volume: 42680,
  taxas: 853.6,
  ticketMedio: 187.3,
  transacoes: 228,
  cliques: 3140,
  checkoutsIniciados: 1180,
  pagamentosAprovados: 402,
  volumeDelta: 12.4,
  taxasDelta: -3.1,
  ticketDelta: 5.8,
  transacoesDelta: 9.2,
  cliquesDelta: 18.6,
  conversaoDelta: 2.1,
}

const TREND = [18, 22, 19, 26, 24, 31, 28, 35, 33, 41, 38, 47, 44, 52].map((v, i) => ({ dia: i, valor: v }))

const CARTEIRA = [
  { key: 'principal', label: 'PIX Principal', valor: 27140, color: '#ff6a00' },
  { key: 'plus', label: 'PIX Plus', valor: 15540, color: '#ffb566' },
]

const ORIGEM = [
  { key: 'link', label: 'Link de pagamento', valor: 19820, color: '#ff6a00' },
  { key: 'cobranca', label: 'Cobrança avulsa', valor: 12040, color: '#ffb566' },
  { key: 'api', label: 'API', valor: 6710, color: '#34d399' },
  { key: 'outro', label: 'Outro', valor: 4110, color: '#7dd3fc' },
]

const CANAL = [
  { key: 'link', label: 'Link de pagamento', valor: 21400, icon: Link2, color: '#ff6a00' },
  { key: 'email', label: 'Cobrar por e-mail', valor: 12680, icon: Mail, color: '#ffb566' },
  { key: 'whatsapp', label: 'Cobrar por WhatsApp', valor: 8600, icon: MessageCircle, color: '#34d399' },
]

const FUNIL = [
  { label: 'Cliques no link', valor: BASE.cliques, cor: '#ff6a00' },
  { label: 'Checkout iniciado', valor: BASE.checkoutsIniciados, cor: '#ffb566' },
  { label: 'Pagamento aprovado', valor: BASE.pagamentosAprovados, cor: '#34d399' },
]

const LINKS_RANKING = [
  { nome: 'E-book: Growth pra criadores', cliques: 1240, conversoes: 261, receita: 10414 },
  { nome: 'Packs exclusivos — Creator', cliques: 890, conversoes: 118, receita: 8262 },
  { nome: 'Consultoria de carreira — 1h', cliques: 640, conversoes: 34, receita: 6698 },
  { nome: 'Mentoria em grupo — Turma 04', cliques: 370, conversoes: 9, receita: 3150 },
]

const CONTRAPARTES = [
  { nome: 'Ana Costa', transacoes: 14, recebido: 3120, enviado: 0, total: 3120 },
  { nome: 'Carlos Mendes', transacoes: 9, recebido: 1980, enviado: 350, total: 2330 },
  { nome: 'Julia Teixeira', transacoes: 7, recebido: 0, enviado: 1420, total: 1420 },
  { nome: 'Pedro Alves', transacoes: 5, recebido: 890, enviado: 0, total: 890 },
]

function Delta({ value }: { value: number }) {
  const positive = value >= 0
  return (
    <span className={`flex items-center gap-0.5 text-[11px] font-medium ${positive ? 'text-emerald-400' : 'text-red-400'}`}>
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? '+' : ''}
      {value.toFixed(1)}%
    </span>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  delta,
}: {
  icon: typeof TrendingUp
  label: string
  value: string
  delta?: number
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="truncate text-lg font-semibold tabular-nums text-white">{value}</p>
        {delta !== undefined && <Delta value={delta} />}
      </div>
    </div>
  )
}

function TrendMiniChart({ data }: { data: { dia: number; valor: number }[] }) {
  const w = 640
  const h = 200
  const pad = 24
  const max = Math.max(...data.map((d) => d.valor))
  const stepX = (w - pad * 2) / (data.length - 1)
  const coords = data.map((d, i) => [pad + i * stepX, h - pad - (d.valor / max) * (h - pad * 2)] as const)
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ')
  const area = `${line} L ${coords[coords.length - 1][0]} ${h - pad} L ${coords[0][0]} ${h - pad} Z`
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="relatorio-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#relatorio-area)" />
      <path d={line} fill="none" stroke="#ff8a3d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Donut({ items, total }: { items: { key: string; label: string; valor: number; color: string }[]; total: number }) {
  const r = 40
  const circ = 2 * Math.PI * r
  let acc = 0
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <svg viewBox="0 0 100 100" className="h-36 w-36 shrink-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
        {items.map((item) => {
          const pct = total > 0 ? item.valor / total : 0
          const dash = pct * circ
          const offset = acc
          acc += dash
          return (
            <circle
              key={item.key}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={item.color}
              strokeWidth="14"
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          )
        })}
      </svg>
      <ul className="w-full min-w-0 space-y-2">
        {items.map((item) => {
          const pct = total > 0 ? (item.valor / total) * 100 : 0
          return (
            <li key={item.key} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="truncate text-white/75">{item.label}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-semibold tabular-nums text-white">{pct.toFixed(0)}%</span>
                <span className="ml-1.5 font-mono text-[11px] tabular-nums text-white/40">{formatBRL(item.valor)}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function RelatoriosPage() {
  const [periodo, setPeriodo] = useState<Periodo>('30')
  const f = FATOR[periodo]

  const dados = useMemo(
    () => ({
      volume: BASE.volume * f,
      taxas: BASE.taxas * f,
      ticketMedio: BASE.ticketMedio,
      transacoes: Math.round(BASE.transacoes * f),
      cliques: Math.round(BASE.cliques * f),
      checkoutsIniciados: Math.round(BASE.checkoutsIniciados * f),
      pagamentosAprovados: Math.round(BASE.pagamentosAprovados * f),
    }),
    [f]
  )

  const taxaConversao = (dados.pagamentosAprovados / dados.cliques) * 100
  const carteiraTotal = CARTEIRA.reduce((s, c) => s + c.valor, 0)
  const origemTotal = ORIGEM.reduce((s, o) => s + o.valor, 0)
  const canalTotal = CANAL.reduce((s, c) => s + c.valor, 0)
  const funilMax = FUNIL[0].valor

  return (
    <PainelShell title="Relatórios">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Analytics</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Relatórios</h2>
            <p className="mt-1.5 text-sm text-white/55">Visão analítica das suas movimentações, cliques e conversão.</p>
          </div>
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
            {(['7', '30', '90'] as Periodo[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriodo(p)}
                className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${
                  periodo === p ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
                }`}
              >
                {p} dias
              </button>
            ))}
          </div>
        </div>

        {/* Stats principais */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={TrendingUp} label="Volume movimentado" value={formatBRL(dados.volume)} delta={BASE.volumeDelta} />
          <StatCard icon={Receipt} label="Taxas pagas" value={formatBRL(dados.taxas)} delta={BASE.taxasDelta} />
          <StatCard icon={Wallet} label="Ticket médio" value={formatBRL(dados.ticketMedio)} delta={BASE.ticketDelta} />
          <StatCard icon={Hash} label="Transações" value={String(dados.transacoes)} delta={BASE.transacoesDelta} />
        </div>

        {/* Stats de conversão */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={MousePointerClick} label="Cliques em links" value={String(dados.cliques)} delta={BASE.cliquesDelta} />
          <StatCard icon={ShoppingCart} label="Checkouts iniciados" value={String(dados.checkoutsIniciados)} />
          <StatCard icon={Trophy} label="Pagamentos aprovados" value={String(dados.pagamentosAprovados)} />
          <StatCard icon={Percent} label="Taxa de conversão" value={`${taxaConversao.toFixed(1)}%`} delta={BASE.conversaoDelta} />
        </div>

        {/* Receita no período */}
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <p className="text-sm font-semibold text-white">Receita no período</p>
          <p className="mt-0.5 text-[13px] text-white/45">Evolução dos valores recebidos (cash-in)</p>
          <div className="mt-4">
            <TrendMiniChart data={TREND} />
          </div>
        </div>

        {/* Funil de conversão */}
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <p className="text-sm font-semibold text-white">Funil de conversão</p>
          <p className="mt-0.5 text-[13px] text-white/45">Do clique no link até o pagamento aprovado</p>
          <div className="mt-5 space-y-3">
            {FUNIL.map((stage, i) => {
              const pct = (stage.valor / funilMax) * 100
              const prevPct = i > 0 ? (FUNIL[i - 1].valor / funilMax) * 100 : null
              const dropoff = i > 0 ? 100 - (stage.valor / FUNIL[i - 1].valor) * 100 : null
              return (
                <div key={stage.label}>
                  <div className="mb-1 flex items-center justify-between text-[13px]">
                    <span className="font-medium text-white/80">{stage.label}</span>
                    <span className="tabular-nums text-white/50">
                      {stage.valor.toLocaleString('pt-BR')}
                      {dropoff !== null && <span className="ml-2 text-red-400/80">−{dropoff.toFixed(0)}%</span>}
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-white/[0.05]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: stage.cor }}
                    />
                  </div>
                  {prevPct !== null && <div className="h-1" />}
                </div>
              )
            })}
          </div>
        </div>

        {/* Cliques por link */}
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <p className="mb-4 text-sm font-semibold text-white">Cliques por link</p>
          <div className="space-y-3">
            {LINKS_RANKING.map((l) => {
              const conv = (l.conversoes / l.cliques) * 100
              return (
                <div key={l.nome} className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="truncate text-[14px] font-medium text-white/85">{l.nome}</p>
                    <p className="font-mono text-[12px] tabular-nums text-white/40">{formatBRL(l.receita)}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-4 text-[12px] text-white/45">
                    <span className="flex items-center gap-1">
                      <MousePointerClick className="h-3 w-3" /> {l.cliques} cliques
                    </span>
                    <span>{l.conversoes} conversões</span>
                    <span className={conv >= 15 ? 'text-emerald-400' : 'text-white/45'}>{conv.toFixed(1)}% conversão</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
                    <div className="h-full rounded-full bg-[#ff6a00]" style={{ width: `${Math.min(conv * 4, 100)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Breakdowns */}
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <p className="mb-4 text-sm font-semibold text-white">Por carteira</p>
            <Donut items={CARTEIRA} total={carteiraTotal} />
          </div>
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <p className="mb-4 text-sm font-semibold text-white">Origem dos recebimentos</p>
            <Donut items={ORIGEM} total={origemTotal} />
          </div>
        </div>

        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <p className="mb-4 text-sm font-semibold text-white">Vendas por canal</p>
          <Donut items={CANAL} total={canalTotal} />
        </div>

        {/* Top contrapartes */}
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <p className="mb-4 text-sm font-semibold text-white">Top contrapartes</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wide text-white/35">
                  <th className="pb-2.5 pr-4 font-medium">Contraparte</th>
                  <th className="pb-2.5 pr-4 font-medium">Transações</th>
                  <th className="pb-2.5 pr-4 font-medium">Recebido</th>
                  <th className="pb-2.5 pr-4 font-medium">Enviado</th>
                  <th className="pb-2.5 font-medium">Volume total</th>
                </tr>
              </thead>
              <tbody>
                {CONTRAPARTES.map((c) => (
                  <tr key={c.nome} className="border-b border-white/[0.04] last:border-0">
                    <td className="py-3 pr-4 font-semibold text-white/85">{c.nome}</td>
                    <td className="py-3 pr-4 tabular-nums text-white/70">{c.transacoes}</td>
                    <td className="py-3 pr-4 tabular-nums text-emerald-400">{c.recebido > 0 ? formatBRL(c.recebido) : '—'}</td>
                    <td className="py-3 pr-4 tabular-nums text-white/70">{c.enviado > 0 ? formatBRL(c.enviado) : '—'}</td>
                    <td className="py-3 font-semibold tabular-nums text-white">{formatBRL(c.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/relatorios-banner.png"
            alt="Pintura de um grupo de ilusionistas, em tons de laranja"
            className="h-[200px] w-full object-cover sm:h-[240px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Nada de mágica</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Todo número, rastreável</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              De cada clique até o pagamento aprovado — você vê exatamente onde o dinheiro nasce.
            </p>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}
