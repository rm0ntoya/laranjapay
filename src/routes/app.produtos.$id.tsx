import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Loader2, ArrowLeft, LinkIcon } from "lucide-react";
import { toast } from "sonner";
import {
  listarProdutosFn,
  atualizarProdutoFn,
  listarOfertasFn,
  criarOfertaFn,
  atualizarOfertaFn,
} from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/app/produtos/$id")({
  head: () => ({ meta: [{ title: "Produto — LaranjaPay" }] }),
  component: ProdutoDetalhe,
});

const brl = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    centsToReais(cents),
  );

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

  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editingInfo, setEditingInfo] = useState(false);
  const salvarProduto = useMutation({
    mutationFn: () =>
      atualizarProdutoFn({
        data: { id, name: editName, description: editDescription || undefined },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["produtos"] });
      setEditingInfo(false);
      toast.success("Produto atualizado");
    },
  });

  const [novaOfertaNome, setNovaOfertaNome] = useState("");
  const [novaOfertaPreco, setNovaOfertaPreco] = useState("");
  const [showNovaOferta, setShowNovaOferta] = useState(false);
  const criarOferta = useMutation({
    mutationFn: () =>
      criarOfertaFn({
        data: {
          productId: id,
          internalName: novaOfertaNome,
          priceCents: novaOfertaPreco
            ? Math.round(parseFloat(novaOfertaPreco.replace(",", ".")) * 100)
            : undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ofertas", id] });
      setNovaOfertaNome("");
      setNovaOfertaPreco("");
      setShowNovaOferta(false);
      toast.success("Oferta criada");
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha ao criar oferta"),
  });

  const [editandoOfertaId, setEditandoOfertaId] = useState<string | null>(null);
  const [precoEdit, setPrecoEdit] = useState("");
  const atualizarPreco = useMutation({
    mutationFn: (offerId: string) =>
      atualizarOfertaFn({
        data: { offerId, priceCents: Math.round(parseFloat(precoEdit.replace(",", ".")) * 100) },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ofertas", id] });
      setEditandoOfertaId(null);
      toast.success("Preço atualizado");
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha ao atualizar"),
  });

  if (!produto) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate({ to: "/app/produtos" })}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar para produtos
      </button>

      <div className="rounded-2xl border border-border bg-card p-5">
        {editingInfo ? (
          <div className="space-y-3">
            <Field label="Nome" htmlFor="edit-nome">
              <Input
                id="edit-nome"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </Field>
            <Field label="Descrição" optional htmlFor="edit-descricao">
              <Textarea
                id="edit-descricao"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={2}
              />
            </Field>
            <div className="flex gap-2">
              <Button
                variant="brand"
                size="sm"
                onClick={() => salvarProduto.mutate()}
                disabled={salvarProduto.isPending}
              >
                Salvar
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEditingInfo(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-muted text-muted-foreground">
                <Package className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
                  {produto.name}
                </h1>
                {produto.description && (
                  <p className="text-sm text-muted-foreground">{produto.description}</p>
                )}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditName(produto.name);
                setEditDescription(produto.description ?? "");
                setEditingInfo(true);
              }}
            >
              Editar
            </Button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-foreground">Ofertas</p>
        <Button variant="outline" size="sm" onClick={() => setShowNovaOferta((v) => !v)}>
          <Plus className="h-3.5 w-3.5" /> Nova oferta
        </Button>
      </div>

      {showNovaOferta && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <Field label="Nome interno" htmlFor="nova-oferta-nome">
            <Input
              id="nova-oferta-nome"
              value={novaOfertaNome}
              onChange={(e) => setNovaOfertaNome(e.target.value)}
              placeholder="Ex.: Lançamento"
            />
          </Field>
          <Field
            label="Preço (R$)"
            optional
            hint="Mínimo R$ 5,00. Pode preencher depois — oferta sem preço fica pendente."
            htmlFor="nova-oferta-preco"
          >
            <Input
              id="nova-oferta-preco"
              value={novaOfertaPreco}
              onChange={(e) => setNovaOfertaPreco(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              className="tabular-nums"
            />
          </Field>
          <Button
            variant="brand"
            onClick={() => criarOferta.mutate()}
            disabled={!novaOfertaNome || criarOferta.isPending}
          >
            {criarOferta.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Criar oferta
          </Button>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando ofertas...</p>
      ) : (
        <ul className="space-y-2">
          {ofertas.map((o) => (
            <li key={o.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-foreground">{o.internalName}</p>
                    <Badge variant={o.isActive ? "success" : "neutral"}>
                      {o.isActive ? "Ativa" : "Pendente"}
                    </Badge>
                  </div>
                  {editandoOfertaId === o.id ? (
                    <div className="mt-1.5 flex items-center gap-2">
                      <Input
                        value={precoEdit}
                        onChange={(e) => setPrecoEdit(e.target.value)}
                        inputMode="decimal"
                        placeholder="0,00"
                        className="h-9 w-32 tabular-nums"
                        autoFocus
                      />
                      <Button
                        variant="brand"
                        size="sm"
                        onClick={() => atualizarPreco.mutate(o.id)}
                        disabled={atualizarPreco.isPending}
                      >
                        Salvar
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setEditandoOfertaId(null)}>
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setEditandoOfertaId(o.id);
                        setPrecoEdit(o.priceCents ? String(centsToReais(o.priceCents)) : "");
                      }}
                      className="text-sm tabular-nums text-muted-foreground hover:text-foreground"
                    >
                      {o.priceCents ? brl(o.priceCents) : "Pendente — definir preço"}
                    </button>
                  )}
                </div>
                {o.isActive && (
                  <a
                    href={`/app/links/novo?offerId=${o.id}`}
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    <LinkIcon className="h-3.5 w-3.5" /> Gerar link
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
