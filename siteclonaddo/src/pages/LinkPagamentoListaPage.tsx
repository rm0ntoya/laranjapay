import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus, Search, Copy, Check, PauseCircle, PlayCircle, Trash2, Pencil, Link2,
  CheckCircle2, CreditCard, Wallet, X,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type Status = 'active' | 'paused'
type PagLink = {
  id: string
  title: string
  slug: string
  status: Status
  usedCount: number
  amountReais: number | null
  revenueReais: number
  criadoEm: string
}

const LINKS_INICIAIS: PagLink[] = [
  { id: 'l1', title: 'Consultoria de carreira — 1h', slug: 'consultoria-carreira', status: 'active', usedCount: 34, amountReais: 197, revenueReais: 6698, criadoEm: '02/06/2026' },
  { id: 'l2', title: 'Packs exclusivos — Creator', slug: 'packs-creator', status: 'active', usedCount: 118, amountReais: null, revenueReais: 8262, criadoEm: '18/05/2026' },
  { id: 'l3', title: 'Mentoria em grupo — Turma 04', slug: 'mentoria-turma-04', status: 'paused', usedCount: 9, amountReais: 350, revenueReais: 3150, criadoEm: '11/04/2026' },
  { id: 'l4', title: 'E-book: Growth pra criadores', slug: 'ebook-growth', status: 'active', usedCount: 261, amountReais: 39.9, revenueReais: 10414, criadoEm: '30/03/2026' },
]

export default function LinkPagamentoListaPage() {
  const [links, setLinks] = useState(LINKS_INICIAIS)
  const [busca, setBusca] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<PagLink | null>(null)

  const filtrados = links.filter((l) => l.title.toLowerCase().includes(busca.toLowerCase()))

  function copiar(slug: string) {
    navigator.clipboard?.writeText(`https://laranjapay.com/pay/${slug}`)
    setCopied(slug)
    setTimeout(() => setCopied(null), 1500)
  }

  function toggleStatus(id: string) {
    setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, status: l.status === 'active' ? 'paused' : 'active' } : l)))
  }

  function deletar() {
    if (!confirmDelete) return
    setLinks((prev) => prev.filter((l) => l.id !== confirmDelete.id))
    setConfirmDelete(null)
  }

  const stats = [
    { label: 'Total de links', value: String(links.length), icon: Link2 },
    { label: 'Ativos', value: String(links.filter((l) => l.status === 'active').length), icon: CheckCircle2 },
    { label: 'Pagamentos', value: String(links.reduce((s, l) => s + l.usedCount, 0)), icon: CreditCard },
    { label: 'Receita total', value: formatBRL(links.reduce((s, l) => s + l.revenueReais, 0)), icon: Wallet },
  ]

  return (
    <PainelShell title="Link de pagamento">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Links de pagamento</h2>
          </div>
          <Link
            to="/painel/link-pagamento/novo"
            className="btn-brand flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Criar link
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <s.icon className="h-3 w-3" /> {s.label}
              </p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums text-white">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/links-banner.png"
            alt="Pintura de uma máscara de palhaço com losangos azuis, em tons de laranja"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sempre no controle</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Pause, edite ou apague quando quiser</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Cada link é seu — sem multa de cancelamento, sem letra miúda.
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar link..."
            className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
          />
        </div>

        {filtrados.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
            <Link2 className="mx-auto h-8 w-8 text-white/20" />
            <p className="mt-3 text-sm font-medium text-white/60">
              {links.length === 0 ? 'Nenhum link ainda' : 'Nenhum link encontrado'}
            </p>
            <p className="mt-1 text-[13px] text-white/35">
              {links.length === 0 ? 'Crie o primeiro link de pagamento.' : 'Tenta buscar por outro termo.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtrados.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/[0.15] sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <p className="truncate text-[15px] font-semibold text-white">{l.title}</p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
                        l.status === 'active' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.08] text-white/45'
                      }`}
                    >
                      {l.status === 'active' ? 'Ativo' : 'Pausado'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[12px] text-white/40">laranjapay.com/pay/{l.slug}</p>
                  <p className="mt-1.5 text-[13px] tabular-nums text-white/55">
                    {l.usedCount} pagamento{l.usedCount === 1 ? '' : 's'}
                    {l.amountReais !== null && ` · ${formatBRL(l.amountReais)}`} · {formatBRL(l.revenueReais)} arrecadados
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => copiar(l.slug)}
                    title="Copiar link"
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    {copied === l.slug ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={() => toggleStatus(l.id)}
                    title={l.status === 'active' ? 'Pausar' : 'Ativar'}
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    {l.status === 'active' ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                  </button>
                  <Link
                    to="/painel/link-pagamento/novo"
                    title="Editar"
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <button
                    onClick={() => setConfirmDelete(l)}
                    title="Excluir"
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {confirmDelete && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/70 backdrop-blur-sm"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative mx-4 w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]"
          >
            <button
              onClick={() => setConfirmDelete(null)}
              aria-label="Fechar"
              className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-red-500/15 text-red-400">
              <Trash2 className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-lg font-semibold text-white">Excluir link?</h3>
            <p className="mt-1.5 text-sm text-white/55">
              <span className="font-medium text-white/80">{confirmDelete.title}</span> vai parar de aceitar pagamentos
              imediatamente. Essa ação não pode ser desfeita.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="h-11 flex-1 rounded-xl border border-white/[0.1] text-sm font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={deletar}
                className="h-11 flex-1 rounded-xl bg-red-500 text-sm font-semibold text-white transition-colors hover:bg-red-600"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </PainelShell>
  )
}
