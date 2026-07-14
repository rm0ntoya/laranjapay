import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, ArrowLeft, Link2, Pencil, Check, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  listarProdutosFn,
  atualizarProdutoFn,
  listarOfertasFn,
  criarOfertaFn,
  atualizarOfertaFn,
} from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/produtos/$id")({
  head: () => ({ meta: [{ title: "Produto — LaranjaPay" }] }),
  component: ProdutoDetalhe,
});

const brl = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function ProdutoDetalhe() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: produtos } = useQuery({
    queryKey: ["produtos"],
    queryFn: () => listarProdutosFn(),
  });
  const produto = produtos?.find((p) => p.id === id);
  const { data: ofertas = [], isLoading } = useQuery({
    queryKey: ["ofertas", id],
    queryFn: () => listarOfertasFn({ data: { productId: id } }),
  });

  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const salvarProduto = useMutation({
    mutationFn: () =>
      atualizarProdutoFn({ data: { id, name: nome.trim() || produto!.name, description: descricao.trim() || undefined } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["produtos"] });
      setEditando(false);
      toast.success("Produto atualizado");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao salvar"),
  });

  const [novaOferta, setNovaOferta] = useState(false);
  const [ofertaNome, setOfertaNome] = useState("");
  const [ofertaPreco, setOfertaPreco] = useState("");
  const criarOferta = useMutation({
    mutationFn: () =>
      criarOfertaFn({
        data: {
          productId: id,
          internalName: ofertaNome.trim(),
          priceCents: ofertaPreco ? Math.round(parseFloat(ofertaPreco.replace(",", ".")) * 100) : undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ofertas", id] });
      setOfertaNome("");
      setOfertaPreco("");
      setNovaOferta(false);
      toast.success("Oferta criada");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar oferta"),
  });

  const [editandoOfertaId, setEditandoOfertaId] = useState<string | null>(null);
  const [precoEdit, setPrecoEdit] = useState("");
  const atualizarPreco = useMutation({
    mutationFn: (offerId: string) =>
      atualizarOfertaFn({ data: { offerId, priceCents: Math.round(parseFloat(precoEdit.replace(",", ".")) * 100) } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ofertas", id] });
      setEditandoOfertaId(null);
      toast.success("Preço atualizado");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao atualizar"),
  });

  function iniciarEdicao() {
    if (!produto) return;
    setNome(produto.name);
    setDescricao(produto.description ?? "");
    setEditando(true);
  }

  if (!produto) {
    return (
      <div className="mx-auto max-w-6xl">
        <p className="text-sm text-white/50">Carregando...</p>
        <button
          onClick={() => navigate({ to: "/app/produtos" })}
          className="mt-3 text-sm font-medium text-[#ff8a3d] hover:underline"
        >
          Voltar pra produtos
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <button
        onClick={() => navigate({ to: "/app/produtos" })}
        className="inline-flex items-center gap-2 text-sm text-white/50 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar pra produtos
      </button>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        {editando ? (
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome</label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                Descrição <span className="normal-case tracking-normal text-white/30">(opcional)</span>
              </label>
              <textarea
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                rows={2}
                className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none focus:border-[#ff6a00]/50"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => salvarProduto.mutate()}
                disabled={salvarProduto.isPending}
                className="btn-brand flex h-10 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {salvarProduto.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
              </button>
              <button
                onClick={() => setEditando(false)}
                className="h-10 rounded-xl border border-white/[0.1] px-5 text-sm font-medium text-white/70 transition-colors hover:border-white/25 hover:text-white"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                <Package className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-white">{produto.name}</h2>
                {produto.description && <p className="mt-0.5 text-sm text-white/50">{produto.description}</p>}
              </div>
            </div>
            <button
              onClick={iniciarEdicao}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3.5 text-[13px] font-medium text-white/70 transition-colors hover:border-white/25 hover:text-white"
            >
              <Pencil className="h-3.5 w-3.5" /> Editar
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">Ofertas</p>
        <button
          onClick={() => setNovaOferta((v) => !v)}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.1] px-3.5 text-[13px] font-medium text-white/70 transition-colors hover:border-white/25 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Nova oferta
        </button>
      </div>

      {novaOferta && (
        <div className="space-y-3 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome interno</label>
            <input
              value={ofertaNome}
              onChange={(e) => setOfertaNome(e.target.value)}
              placeholder="Ex.: Lançamento"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
            />
          </div>
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
              Preço (R$) <span className="normal-case tracking-normal text-white/30">(opcional)</span>
            </label>
            <input
              value={ofertaPreco}
              onChange={(e) => setOfertaPreco(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
            />
            <p className="mt-1.5 text-xs text-white/40">Mínimo R$ 5,00. Pode preencher depois — oferta sem preço fica pendente.</p>
          </div>
          <button
            onClick={() => criarOferta.mutate()}
            disabled={!ofertaNome.trim() || criarOferta.isPending}
            className="btn-brand flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {criarOferta.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Criar oferta
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-white/50">Carregando ofertas...</p>
      ) : ofertas.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-12 text-center">
          <p className="text-sm text-white/40">Nenhuma oferta ainda — crie uma acima.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {ofertas.map((o) => (
            <div key={o.id} className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <p className="truncate text-[14px] font-semibold text-white">{o.internalName}</p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
                        o.isActive ? "bg-emerald-500/15 text-emerald-400" : "bg-white/[0.08] text-white/45"
                      }`}
                    >
                      {o.isActive ? "Ativa" : "Pendente"}
                    </span>
                  </div>
                  {editandoOfertaId === o.id ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        autoFocus
                        value={precoEdit}
                        onChange={(e) => setPrecoEdit(e.target.value)}
                        inputMode="decimal"
                        placeholder="0,00"
                        className="h-9 w-32 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
                      />
                      <button
                        onClick={() => atualizarPreco.mutate(o.id)}
                        disabled={atualizarPreco.isPending}
                        className="grid h-9 w-9 place-items-center rounded-lg bg-[#ff6a00] text-white transition-colors hover:bg-[#ff7a1a] disabled:opacity-60"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setEditandoOfertaId(null)}
                        className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setEditandoOfertaId(o.id);
                        setPrecoEdit(o.priceCents ? String(centsToReais(o.priceCents)).replace(".", ",") : "");
                      }}
                      className="mt-1 text-[13px] tabular-nums text-white/50 hover:text-white/80"
                    >
                      {o.priceCents ? brl(o.priceCents) : "Definir preço"}
                    </button>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {o.isActive && (
                    <a
                      href={`/app/links/novo?offerId=${o.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-1.5 text-[12.5px] font-medium text-white/70 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <Link2 className="h-3.5 w-3.5" /> Gerar link
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
