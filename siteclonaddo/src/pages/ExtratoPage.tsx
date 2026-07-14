import { useMemo, useState } from 'react'
import {
  Search, Download, X, ArrowDownLeft, ArrowUpRight, Minus, Copy, Check, Share2, Webhook,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type Tipo = 'recebido' | 'enviado' | 'taxa'
type Status = 'concluido' | 'pendente' | 'falhou'
type Transacao = {
  id: string
  tipo: Tipo
  valor: number
  contraparte: string
  banco?: string
  documento?: string
  descricao?: string
  data: string
  geradaPorApi?: boolean
}

const TRANSACOES: Transacao[] = [
  { id: 'TX9F3A1C2B', tipo: 'recebido', valor: 297.0, contraparte: 'Maria Silva', banco: 'Nubank', documento: '123.456.789-00', descricao: 'Pedido #1042', data: '2026-07-14T14:22:00Z', geradaPorApi: true },
  { id: 'TX7B2D0E44', tipo: 'recebido', valor: 49.9, contraparte: 'João Pedro', banco: 'Itaú', documento: '987.654.321-00', descricao: 'Assinatura Pro', data: '2026-07-14T12:08:00Z' },
  { id: 'TX5A19FC03', tipo: 'enviado', valor: 1200.0, contraparte: 'Saque — conta pessoal', descricao: 'Saque automático', data: '2026-07-14T09:30:00Z' },
  { id: 'TX2C88B1AE', tipo: 'taxa', valor: 4.5, contraparte: 'Taxa LaranjaPay', descricao: 'Taxa sobre recebimento', data: '2026-07-14T09:30:00Z' },
  { id: 'TX881DE4F0', tipo: 'recebido', valor: 89.9, contraparte: 'Ana Costa', banco: 'Bradesco', documento: '456.789.123-00', descricao: 'Rifa #12', data: '2026-07-13T21:47:00Z' },
  { id: 'TX3391AC7D', tipo: 'recebido', valor: 590.0, contraparte: 'Carlos Mendes', banco: 'Santander', documento: '321.654.987-00', descricao: 'Pedido #1039', data: '2026-07-13T18:15:00Z' },
  { id: 'TX0F5B2A11', tipo: 'enviado', valor: 350.0, contraparte: 'Julia Teixeira', banco: 'Inter', documento: '789.123.456-00', descricao: 'Transferência interna', data: '2026-07-13T16:02:00Z' },
  { id: 'TXA412D9C6', tipo: 'enviado', valor: 120.0, contraparte: 'Pedro Alves', banco: 'C6 Bank', documento: '159.753.486-00', descricao: 'Reembolso', data: '2026-07-12T11:40:00Z' },
]

const STATUS_MOCK: Record<string, Status> = {
  TX9F3A1C2B: 'concluido', TX7B2D0E44: 'concluido', TX5A19FC03: 'concluido', TX2C88B1AE: 'concluido',
  TX881DE4F0: 'concluido', TX3391AC7D: 'pendente', TX0F5B2A11: 'concluido', TXA412D9C6: 'falhou',
}

const FILTERS = [
  { key: 'todos', label: 'Todos' },
  { key: 'recebido', label: 'Recebidos' },
  { key: 'enviado', label: 'Enviados' },
] as const

const TIPO_LABEL: Record<Tipo, string> = { recebido: 'Recebido', enviado: 'Enviado', taxa: 'Taxa' }
const STATUS_LABEL: Record<Status, string> = { concluido: 'Concluído', pendente: 'Pendente', falhou: 'Falhou' }
const STATUS_CLASS: Record<Status, string> = {
  concluido: 'bg-emerald-500/15 text-emerald-400',
  pendente: 'bg-[#ffb566]/15 text-[#ffb566]',
  falhou: 'bg-red-500/15 text-red-400',
}

function formatData(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso))
}
function formatHora(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}
function groupLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date('2026-07-14T23:59:59Z')
  const diff = Math.floor((today.getTime() - d.getTime()) / 86400000)
  if (diff <= 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', timeZone: 'UTC' }).format(d)
}

function exportCsv(rows: Transacao[]) {
  const header = ['Data', 'Hora', 'Tipo', 'Contraparte', 'Status', 'Valor (R$)']
  const lines = rows.map((t) =>
    [formatData(t.data), formatHora(t.data), TIPO_LABEL[t.tipo], t.contraparte, STATUS_LABEL[STATUS_MOCK[t.id]], t.valor.toFixed(2).replace('.', ',')].join(';')
  )
  const csv = [header.join(';'), ...lines].join('\r\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `extrato-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function TxIcon({ tipo }: { tipo: Tipo }) {
  const Icon = tipo === 'recebido' ? ArrowDownLeft : tipo === 'enviado' ? ArrowUpRight : Minus
  const tint = tipo === 'recebido' ? 'bg-emerald-500/15 text-emerald-400' : tipo === 'enviado' ? 'bg-[#ff6a00]/15 text-[#ff8a3d]' : 'bg-white/[0.06] text-white/50'
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tint}`}>
      <Icon className="h-4 w-4" />
    </span>
  )
}

/* ---------------------------------- Receipt ---------------------------------- */

function ReceiptModal({ tx, onClose, onReenviarWebhook }: { tx: Transacao; onClose: () => void; onReenviarWebhook: () => void }) {
  const [copied, setCopied] = useState(false)
  const status = STATUS_MOCK[tx.id]
  const sign = tx.tipo === 'recebido' ? '+' : '−'
  const Icon = tx.tipo === 'recebido' ? ArrowDownLeft : tx.tipo === 'enviado' ? ArrowUpRight : Minus

  const rows: [string, string | undefined][] = [
    ['Data e hora', `${formatData(tx.data)} às ${formatHora(tx.data)}`],
    ['Tipo', tx.tipo === 'taxa' ? 'Taxa' : `PIX ${TIPO_LABEL[tx.tipo].toLowerCase()}`],
    ['Contraparte', tx.banco ? `${tx.contraparte} · ${tx.banco}` : tx.contraparte],
    ['CPF/CNPJ', tx.documento],
    ['Descrição', tx.descricao],
  ]

  function copiarId() {
    navigator.clipboard?.writeText(tx.id)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-[380px]">
        {/* Paper receipt */}
        <div
          className="relative overflow-hidden bg-[#f6f1e7] text-[#1a1a1a] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]"
          style={{
            maskImage:
              'radial-gradient(circle 7px at 16px 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at 16px 100%, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 100%, transparent 7px, black 7.5px)',
            maskComposite: 'intersect',
            WebkitMaskImage:
              'radial-gradient(circle 7px at 16px 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at 16px 100%, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 100%, transparent 7px, black 7.5px)',
          }}
        >
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="absolute right-3 top-3 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/[0.06] text-black/50 transition-colors hover:bg-black/[0.12] hover:text-black"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <div className="px-6 pb-4 pt-8 text-center font-mono">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-black/50">LaranjaPay</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-black/35">Comprovante de transação</p>

            <span className="mx-auto mt-4 grid h-12 w-12 place-items-center rounded-full border border-black/10 bg-black/[0.04]">
              <Icon className="h-5 w-5" />
            </span>
            <p className="mt-2 text-[12px] text-black/50">{TIPO_LABEL[tx.tipo]}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{sign} {formatBRL(tx.valor)}</p>
            <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wide ${
              status === 'concluido' ? 'bg-emerald-600/10 text-emerald-700' : status === 'pendente' ? 'bg-amber-600/10 text-amber-700' : 'bg-red-600/10 text-red-700'
            }`}>
              {STATUS_LABEL[status]}
            </span>
          </div>

          <div className="mx-6 border-t border-dashed border-black/20" />

          <div className="px-6 py-3 font-mono">
            <p className="pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-black/40">Detalhes</p>
            <div className="divide-y divide-black/[0.08]">
              {rows.filter(([, v]) => v).map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[12px] text-black/45">{label}</span>
                  <span className="max-w-[60%] text-right text-[12.5px] font-medium">{value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[12px] text-black/45">ID da transação</span>
                <button onClick={copiarId} className="flex items-center gap-1.5 text-[12px] font-medium hover:text-black/70">
                  <span className="truncate">{tx.id}</span>
                  {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3 text-black/35" />}
                </button>
              </div>
            </div>
          </div>

          {status === 'falhou' && (
            <div className="mx-6 mb-2 rounded-lg bg-red-600/[0.08] p-3 font-mono text-[11.5px] text-red-700">
              Motivo: saldo insuficiente no momento da transferência.
            </div>
          )}

          <div className="mx-6 border-t border-dashed border-black/20" />

          <div className="px-6 pb-6 pt-4 text-center font-mono">
            <p className="text-[10px] text-black/30">
              Emitido em {formatData('2026-07-14T00:00:00Z')} · laranjapay.com
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <button
            className="btn-brand flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white"
          >
            <Share2 className="h-4 w-4" /> Compartilhar comprovante
          </button>
          {tx.geradaPorApi && STATUS_MOCK[tx.id] === 'concluido' && (
            <button
              onClick={onReenviarWebhook}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-black/40 text-sm font-semibold text-white/80 backdrop-blur-xl transition-colors hover:border-white/25 hover:text-white"
            >
              <Webhook className="h-4 w-4" /> Reenviar webhook
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------- Page ---------------------------------- */

export default function ExtratoPage() {
  const [tipo, setTipo] = useState<(typeof FILTERS)[number]['key']>('todos')
  const [busca, setBusca] = useState('')
  const [selected, setSelected] = useState<Transacao | null>(null)
  const [webhookDialog, setWebhookDialog] = useState<Transacao | null>(null)

  const filtered = useMemo(
    () =>
      TRANSACOES.filter((t) => {
        if (tipo !== 'todos' && t.tipo !== tipo) return false
        if (busca && !t.contraparte.toLowerCase().includes(busca.toLowerCase())) return false
        return true
      }),
    [tipo, busca]
  )

  const groups = useMemo(() => {
    const map = new Map<string, Transacao[]>()
    for (const t of filtered) {
      const k = groupLabel(t.data)
      if (!map.has(k)) map.set(k, [])
      map.get(k)!.push(t)
    }
    return Array.from(map.entries())
  }, [filtered])

  const hasFilters = tipo !== 'todos' || busca !== ''

  return (
    <PainelShell title="Extrato">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Movimentações</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Extrato</h2>
            <p className="mt-1.5 text-sm text-white/55">Todas as suas movimentações, uma por uma.</p>
          </div>
          <button
            onClick={() => exportCsv(filtered)}
            disabled={filtered.length === 0}
            className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] px-4 text-[13px] font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> Exportar CSV
          </button>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/painel-elite.png"
            alt="Retratos de figuras icônicas do cinema"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Nada se perde</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cada centavo, documentado</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Toda movimentação vira um comprovante — clique numa transação pra ver o detalhe completo.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setTipo(f.key)}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                  tipo === f.key ? 'border-transparent bg-[#ff6a00] text-white' : 'border-white/[0.1] text-white/60 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por contraparte"
              className="h-10 w-full rounded-full border border-white/[0.08] bg-white/[0.03] pl-10 pr-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />
          </div>
        </div>

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2">
            {tipo !== 'todos' && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/70">
                {FILTERS.find((f) => f.key === tipo)?.label}
                <button onClick={() => setTipo('todos')} className="text-white/40 hover:text-white">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {busca && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/70">
                Busca: "{busca}"
                <button onClick={() => setBusca('')} className="text-white/40 hover:text-white">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <button onClick={() => { setTipo('todos'); setBusca('') }} className="text-xs font-medium text-[#ff8a3d] hover:underline">
              Limpar todos
            </button>
          </div>
        )}

        {groups.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
            <p className="text-sm font-medium text-white/60">Nenhuma transação encontrada</p>
            <p className="mt-1 text-[13px] text-white/35">Tente ajustar os filtros ou o termo de busca.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map(([label, items]) => (
              <div key={label}>
                <h3 className="mb-2 px-1 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">{label}</h3>
                <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black/40 backdrop-blur-xl">
                  {items.map((t, i) => {
                    const status = STATUS_MOCK[t.id]
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSelected(t)}
                        className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03] ${
                          i > 0 ? 'border-t border-white/[0.05]' : ''
                        }`}
                      >
                        <TxIcon tipo={t.tipo} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-medium text-white/90">{t.contraparte}</p>
                          <p className="truncate text-[12px] text-white/40">
                            {TIPO_LABEL[t.tipo]}
                            {t.descricao ? ` · ${t.descricao}` : ''}
                          </p>
                        </div>
                        <span className="hidden shrink-0 text-[12.5px] text-white/40 sm:block">{formatHora(t.data)}</span>
                        <span className={`hidden shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide sm:inline-block ${STATUS_CLASS[status]}`}>
                          {STATUS_LABEL[status]}
                        </span>
                        <span className={`shrink-0 text-[14px] font-semibold tabular-nums ${t.tipo === 'recebido' ? 'text-emerald-400' : 'text-white/85'}`}>
                          {t.tipo === 'recebido' ? '+' : '−'} {formatBRL(t.valor)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <ReceiptModal
          tx={selected}
          onClose={() => setSelected(null)}
          onReenviarWebhook={() => {
            setWebhookDialog(selected)
            setSelected(null)
          }}
        />
      )}

      {webhookDialog && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setWebhookDialog(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#0a0705] p-5">
            <div className="mb-3 flex items-center gap-2 text-red-400">
              <Webhook className="h-5 w-5 shrink-0" />
              <p className="text-sm font-semibold">Cuidado ao reenviar</p>
            </div>
            <p className="mb-4 text-sm text-white/60">
              Isso reenvia a notificação dessa cobrança pro seu sistema — se ele não checar duplicidade pelo ID da
              transação, pode creditar o valor de novo.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setWebhookDialog(null)}
                className="flex-1 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600"
              >
                Reenviar mesmo assim
              </button>
              <button onClick={() => setWebhookDialog(null)} className="flex-1 rounded-xl border border-white/[0.1] px-4 py-2.5 text-sm font-medium text-white/80">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </PainelShell>
  )
}
