import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, criarProdutoFn, arquivarProdutoFn } from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/produtos")({
  head: () => ({ meta: [{ title: "Produtos — LaranjaPay" }] }),
  component: ProdutosPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function ProdutosPage() {
  const qc = useQueryClient();
  const { data: produtos = [], isLoading } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");

  const criar = useMutation({
    mutationFn: () => criarProdutoFn({ data: { name, description: description || undefined, priceCents: Math.round(parseFloat(price.replace(",", ".")) * 100) } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["produtos"] }); setName(""); setPrice(""); setDescription(""); toast.success("Produto criado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  const arquivar = useMutation({ mutationFn: (id: string) => arquivarProdutoFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["produtos"] }) });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Plus className="h-4 w-4" /> Novo produto</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do produto" className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="Preço (R$)" className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          <button onClick={() => criar.mutate()} disabled={!name || !price || criar.isPending} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Adicionar
          </button>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrição (opcional)" rows={2} className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : produtos.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <Package className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhum produto ainda.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {produtos.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div><p className="font-semibold text-foreground">{p.name}</p>{p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}</div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-foreground">{brl(p.priceCents)}</span>
                <button onClick={() => arquivar.mutate(p.id)} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted" title="Excluir"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
