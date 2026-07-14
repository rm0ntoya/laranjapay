import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import {
  UserPlus, MoreVertical, Send, Pencil, Trash2, X, Users, ShieldCheck, Sparkles,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import {
  getContatos, subscribe, criarContato, atualizarContato, removerContato, type Contato, type TipoChave,
} from '../lib/contatos-store'

function detectarTipo(chave: string): TipoChave {
  const v = chave.trim()
  if (/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(v)) return 'CPF'
  if (/^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(v)) return 'CNPJ'
  if (/@/.test(v)) return 'E-mail'
  if (/^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/.test(v)) return 'Telefone'
  return 'Aleatória'
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase()
}

function ContatoModal({
  contato, onClose, onSave,
}: {
  contato: Contato | null
  onClose: () => void
  onSave: (nome: string, chave: string) => void
}) {
  const [nome, setNome] = useState(contato?.nome ?? '')
  const [chave, setChave] = useState(contato?.chave ?? '')

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4 backdrop-blur-sm" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-white/[0.08] bg-[#0a0705] p-6"
      >
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-lg font-medium tracking-tight">{contato ? 'Editar contato' : 'Adicionar contato'}</h3>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/[0.05] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-white/60">Nome</label>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Ana Costa"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none focus:border-[#ff8a3d]/50"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium text-white/60">Chave PIX</label>
            <input
              value={chave}
              onChange={(e) => setChave(e.target.value)}
              placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none focus:border-[#ff8a3d]/50"
            />
            <p className="mt-1.5 text-[11.5px] text-white/35">CPF, CNPJ, e-mail, telefone ou chave aleatória</p>
          </div>
        </div>

        <div className="mt-6 flex gap-2.5">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-white/[0.08] py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-white/[0.04]"
          >
            Cancelar
          </button>
          <button
            disabled={!nome.trim() || !chave.trim()}
            onClick={() => nome.trim() && chave.trim() && onSave(nome.trim(), chave.trim())}
            className="btn-brand flex-1 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Salvar
          </button>
        </div>
      </motion.div>
    </div>
  )
}

function ContatoRow({ contato, onEdit, onRemove }: { contato: Contato; onEdit: () => void; onRemove: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  return (
    <div className="group flex items-center gap-3.5 border-b border-white/[0.05] px-5 py-4 last:border-0 hover:bg-white/[0.02]">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-[12.5px] font-semibold text-white">
        {iniciais(contato.nome)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-white">{contato.nome}</p>
        <p className="truncate font-mono text-[12px] text-white/40">{contato.tipoChave} · {contato.chave}</p>
      </div>

      {confirmando ? (
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[12.5px] text-white/50">Remover?</span>
          <button onClick={() => setConfirmando(false)} className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-[12px] text-white/60 hover:bg-white/[0.05]">Não</button>
          <button onClick={onRemove} className="rounded-lg bg-red-500/15 px-2.5 py-1 text-[12px] font-medium text-red-400 hover:bg-red-500/25">Sim, remover</button>
        </div>
      ) : (
        <div className="relative shrink-0">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="grid h-8 w-8 place-items-center rounded-lg text-white/40 opacity-0 transition-colors hover:bg-white/[0.06] hover:text-white group-hover:opacity-100"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-9 z-20 w-44 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a0705] py-1 shadow-2xl">
                <Link
                  to="/painel/enviar"
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-white/80 hover:bg-white/[0.05]"
                >
                  <Send className="h-3.5 w-3.5 text-[#ff8a3d]" /> Enviar PIX
                </Link>
                <button
                  onClick={() => { setMenuOpen(false); onEdit() }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-white/80 hover:bg-white/[0.05]"
                >
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </button>
                <button
                  onClick={() => { setMenuOpen(false); setConfirmando(true) }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remover
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export default function ContatosPage() {
  const contatos = useSyncExternalStore(subscribe, getContatos)
  const [modalOpen, setModalOpen] = useState(false)
  const [editando, setEditando] = useState<Contato | null>(null)

  function abrirNovo() {
    setEditando(null)
    setModalOpen(true)
  }
  function abrirEdicao(c: Contato) {
    setEditando(c)
    setModalOpen(true)
  }
  function salvar(nome: string, chave: string) {
    const tipo = detectarTipo(chave)
    if (editando) atualizarContato(editando.id, { nome, chave, tipoChave: tipo })
    else criarContato(nome, chave, tipo)
    setModalOpen(false)
  }

  return (
    <PainelShell title="Contatos">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/painel-elite.png"
            alt="Pintura em tons de laranja de uma figura elegante"
            className="h-[170px] w-full object-cover sm:h-[200px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/50 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sua agenda PIX</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Contatos salvos, envio em segundos</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Guarde as chaves de quem você mais transfere e pule a digitação toda vez.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Rede de contatos</p>
            <h2 className="mt-1.5 text-2xl font-medium tracking-tight">
              {contatos.length} {contatos.length === 1 ? 'contato salvo' : 'contatos salvos'}
            </h2>
          </div>
          <button
            onClick={abrirNovo}
            className="btn-brand flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
          >
            <UserPlus className="h-4 w-4" /> Adicionar contato
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
          {/* Lista */}
          <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-black/40 backdrop-blur-xl">
            {contatos.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/[0.04] text-white/25">
                  <Users className="h-6 w-6" />
                </span>
                <p className="text-sm text-white/50">Você ainda não tem contatos salvos</p>
                <button onClick={abrirNovo} className="text-[13px] font-medium text-[#ff8a3d] hover:underline">
                  Adicionar seu primeiro contato
                </button>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {contatos.map((c) => (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <ContatoRow contato={c} onEdit={() => abrirEdicao(c)} onRemove={() => removerContato(c.id)} />
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>

          {/* Rail lateral */}
          <div className="space-y-4">
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Ações rápidas</p>
              <div className="space-y-2">
                <Link
                  to="/painel/enviar"
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] px-3.5 py-2.5 text-[13px] font-medium text-white/80 transition-colors hover:bg-white/[0.04]"
                >
                  <Send className="h-4 w-4 text-[#ff8a3d]" /> Enviar PIX pra alguém
                </Link>
                <Link
                  to="/painel/transferir"
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] px-3.5 py-2.5 text-[13px] font-medium text-white/80 transition-colors hover:bg-white/[0.04]"
                >
                  <Sparkles className="h-4 w-4 text-[#ff8a3d]" /> Transferência sem taxa
                </Link>
              </div>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-gradient-to-b from-[#ff6a00]/[0.08] to-black/40 p-5 backdrop-blur-xl">
              <div className="mb-2 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#ff8a3d]" />
                <p className="text-[13px] font-semibold text-white">Chaves conferidas</p>
              </div>
              <p className="text-[12.5px] leading-relaxed text-white/50">
                Sempre confirme o nome do destinatário antes de confiar numa chave salva — evita PIX pro destino errado.
              </p>
            </div>
          </div>
        </div>
      </div>

      {modalOpen && (
        <ContatoModal contato={editando} onClose={() => setModalOpen(false)} onSave={salvar} />
      )}
    </PainelShell>
  )
}
