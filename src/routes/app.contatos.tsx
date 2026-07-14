import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  UserPlus, MoreVertical, Send, Pencil, Trash2, X, Users, ShieldCheck, Sparkles, RefreshCcw,
} from "lucide-react";
import type { Contato } from "@/lib/mock-data";
import { listarContatosFn, criarContatoFn, removerContatoFn } from "@/lib/api/contatos.functions";
import { useTransfer } from "@/components/app/TransferModals";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";
import { SkeletonBlock, SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/contatos")({
  head: () => ({ meta: [{ title: "Contatos — LaranjaPay" }] }),
  component: Contatos,
  loader: () => listarContatosFn(),
  pendingComponent: ContatosSkeleton,
  errorComponent: ContatosError,
});

/** Detecta o tipo de chave PIX pelo formato (o servidor mapeia o rótulo → pixKeyType). */
function detectarTipo(chave: string): string {
  const v = chave.trim();
  if (/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(v)) return "CPF";
  if (/^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(v)) return "CNPJ";
  if (/@/.test(v)) return "E-mail";
  if (/^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/.test(v)) return "Telefone";
  return "Aleatória";
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}

function Contatos() {
  const initialList = Route.useLoaderData();
  const router = useRouter();
  const { openSend } = useTransfer();
  const [list, setList] = useState<Contato[]>(initialList);
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<Contato | null>(null);

  useEffect(() => { setList(initialList); }, [initialList]);

  const refresh = async () => {
    const data = await listarContatosFn();
    setList(data);
    router.invalidate();
  };

  const abrirNovo = () => { setEditando(null); setModalOpen(true); };
  const abrirEdicao = (c: Contato) => { setEditando(c); setModalOpen(true); };

  const salvar = async (nome: string, chave: string) => {
    try {
      await criarContatoFn({ data: { nome, chave, tipoChave: detectarTipo(chave) } });
      toast.success(editando ? "Contato atualizado." : "Contato adicionado.");
      await refresh();
      setModalOpen(false);
    } catch {
      toast.error("Não foi possível salvar o contato.");
    }
  };

  const remover = async (id: string) => {
    try {
      await removerContatoFn({ data: { id } });
      toast.success("Contato removido.");
      await refresh();
    } catch {
      toast.error("Não foi possível remover o contato.");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Banner
        src="/images/painel-elite.png"
        alt="Pintura em tons de laranja de uma figura elegante"
      >
        <SectionLabel className="text-[#ff8a3d]">Sua agenda PIX</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
          Contatos salvos, envio em segundos
        </h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Guarde as chaves de quem você mais transfere e pule a digitação toda vez.
        </p>
      </Banner>

      <div className="flex items-center justify-between">
        <div>
          <SectionLabel>Rede de contatos</SectionLabel>
          <h2 className="mt-1.5 text-2xl font-medium tracking-tight text-white">
            {list.length} {list.length === 1 ? "contato salvo" : "contatos salvos"}
          </h2>
        </div>
        <button
          onClick={abrirNovo}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          <UserPlus className="h-4 w-4" /> Adicionar contato
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
        <GlassCard padded={false} className="overflow-hidden">
          {list.length === 0 ? (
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
              {list.map((c) => (
                <motion.div key={c.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}>
                  <ContatoRow
                    contato={c}
                    onSend={openSend}
                    onEdit={() => abrirEdicao(c)}
                    onRemove={() => remover(c.id)}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </GlassCard>

        <div className="space-y-4">
          <GlassCard padded={false} className="p-5">
            <SectionLabel className="mb-3">Ações rápidas</SectionLabel>
            <div className="space-y-2">
              <button
                onClick={openSend}
                className="flex w-full items-center gap-2.5 rounded-xl border border-white/[0.08] px-3.5 py-2.5 text-left text-[13px] font-medium text-white/80 transition-colors hover:bg-white/[0.04]"
              >
                <Send className="h-4 w-4 text-[#ff8a3d]" /> Enviar PIX pra alguém
              </button>
              <Link
                to="/app/transferir"
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] px-3.5 py-2.5 text-[13px] font-medium text-white/80 transition-colors hover:bg-white/[0.04]"
              >
                <Sparkles className="h-4 w-4 text-[#ff8a3d]" /> Transferência sem taxa
              </Link>
            </div>
          </GlassCard>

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

      {modalOpen && (
        <ContatoModal contato={editando} onClose={() => setModalOpen(false)} onSave={salvar} />
      )}
    </div>
  );
}

function ContatoRow({
  contato, onSend, onEdit, onRemove,
}: {
  contato: Contato;
  onSend: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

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
            aria-label={`Ações para ${contato.nome}`}
            className="grid h-8 w-8 place-items-center rounded-lg text-white/40 opacity-0 transition-colors hover:bg-white/[0.06] hover:text-white group-hover:opacity-100"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-9 z-20 w-44 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a0705] py-1 shadow-2xl">
                <button
                  onClick={() => { setMenuOpen(false); onSend(); }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-white/80 hover:bg-white/[0.05]"
                >
                  <Send className="h-3.5 w-3.5 text-[#ff8a3d]" /> Enviar PIX
                </button>
                <button
                  onClick={() => { setMenuOpen(false); onEdit(); }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-white/80 hover:bg-white/[0.05]"
                >
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </button>
                <button
                  onClick={() => { setMenuOpen(false); setConfirmando(true); }}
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
  );
}

function ContatoModal({
  contato, onClose, onSave,
}: {
  contato: Contato | null;
  onClose: () => void;
  onSave: (nome: string, chave: string) => void;
}) {
  const [nome, setNome] = useState(contato?.nome ?? "");
  const [chave, setChave] = useState(contato?.chave ?? "");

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
          <h3 className="text-lg font-medium tracking-tight text-white">{contato ? "Editar contato" : "Adicionar contato"}</h3>
          <button onClick={onClose} aria-label="Fechar" className="grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/[0.05] hover:text-white">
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
            className="flex-1 rounded-xl bg-gradient-brand py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
          >
            Salvar
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function ContatosSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <SkeletonBlock variant="rect" height={200} className="rounded-3xl" />
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <SkeletonBlock variant="line" width={120} height="1.75rem" />
          <SkeletonBlock variant="line" width={160} height="0.875rem" />
        </div>
        <SkeletonBlock variant="rect" width={170} height={40} className="rounded-xl" />
      </div>
      <SkeletonTableRows rows={5} columns={3} />
    </div>
  );
}

function ContatosError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar seus contatos.</p>
      <button
        onClick={() => { router.invalidate(); reset(); }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}
