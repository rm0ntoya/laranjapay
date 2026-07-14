import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Package, Plus, Trash2, ChevronRight, Boxes, Tag, DollarSign, X } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'
import { getProdutos, subscribe, criarProduto, arquivarProduto, type Produto } from '../lib/produtos-store'

function precoRange(p: Produto) {
  const precos = p.ofertas.map((o) => o.priceCents).filter((v): v is number => v !== null)
  if (precos.length === 0) return null
  const min = Math.min(...precos)
  const max = Math.max(...precos)
  return min === max ? formatBRL(min / 100) : `${formatBRL(min / 100)} – ${formatBRL(max / 100)}`
}

export default function ProdutosPage() {
  const produtos = useSyncExternalStore(subscribe, getProdutos)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<Produto | null>(null)

  const totalOfertas = produtos.reduce((s, p) => s + p.ofertas.length, 0)
  const ofertasAtivas = produtos.reduce((s, p) => s + p.ofertas.filter((o) => o.priceCents !== null).length, 0)

  function criar() {
    if (!nome.trim()) return
    criarProduto(nome.trim(), descricao.trim())
    setNome('')
    setDescricao('')
  }

  return (
    <PainelShell title="Produtos">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Produtos</h2>
          <p className="mt-1.5 text-sm text-white/55">Crie produtos e defina ofertas (preços) pra vincular aos seus links.</p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <Boxes className="h-3 w-3" /> Produtos
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-white">{produtos.length}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <Tag className="h-3 w-3" /> Ofertas
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-white">{totalOfertas}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <DollarSign className="h-3 w-3" /> Ativas
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-white">{ofertasAtivas}</p>
          </div>
        </div>

        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome do produto</label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && criar()}
                placeholder="Ex.: Curso de Marketing Digital"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
            <button
              onClick={criar}
              disabled={!nome.trim()}
              className="btn-brand flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Plus className="h-4 w-4" /> Criar produto
            </button>
          </div>
          <div className="mt-3">
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
              Descrição <span className="normal-case tracking-normal text-white/30">(opcional)</span>
            </label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />
          </div>
          <p className="mt-2 text-xs text-white/40">
            O preço é definido na tela do produto, como uma oferta — você pode criar mais de uma oferta por produto.
          </p>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/produtos-banner.png"
            alt="Pintura de um homem de expressão calculista, em tons de laranja"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Estratégia de preço</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Um produto, várias portas de entrada</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Crie ofertas diferentes pro mesmo produto — lançamento, carrinho fechado, upsell — e gere um link pra cada uma.
            </p>
          </div>
        </div>

        {produtos.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
            <Package className="mx-auto h-8 w-8 text-white/20" />
            <p className="mt-3 text-sm font-medium text-white/60">Nenhum produto ainda</p>
            <p className="mt-1 text-[13px] text-white/35">Crie seu primeiro produto acima.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {produtos.map((p) => {
              const range = precoRange(p)
              return (
                <div
                  key={p.id}
                  className="group flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/[0.15]"
                >
                  <Link to={`/painel/produtos/${p.id}`} className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                      <Package className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-white">{p.name}</p>
                      {p.description && <p className="mt-0.5 truncate text-[12.5px] text-white/45">{p.description}</p>}
                      <p className="mt-1.5 text-[12.5px] text-white/50">
                        {p.ofertas.length} oferta{p.ofertas.length === 1 ? '' : 's'}
                        {range && <span className="ml-1.5 font-medium text-white/70">· {range}</span>}
                      </p>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => setConfirmDelete(p)}
                      title="Arquivar"
                      className="grid h-8 w-8 place-items-center rounded-lg text-white/40 opacity-0 transition-colors group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <Link
                      to={`/painel/produtos/${p.id}`}
                      className="grid h-8 w-8 place-items-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              )
            })}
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
            <h3 className="mt-4 text-lg font-semibold text-white">Arquivar produto?</h3>
            <p className="mt-1.5 text-sm text-white/55">
              <span className="font-medium text-white/80">{confirmDelete.name}</span> e suas ofertas somem da lista. Links já
              criados continuam funcionando.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="h-11 flex-1 rounded-xl border border-white/[0.1] text-sm font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  arquivarProduto(confirmDelete.id)
                  setConfirmDelete(null)
                }}
                className="h-11 flex-1 rounded-xl bg-red-500 text-sm font-semibold text-white transition-colors hover:bg-red-600"
              >
                Arquivar
              </button>
            </div>
          </div>
        </div>
      )}
    </PainelShell>
  )
}
