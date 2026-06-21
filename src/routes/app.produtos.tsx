import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, criarProdutoFn, arquivarProdutoFn } from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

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
      <PageHeader title="Produtos" subtitle="Crie produtos para vincular aos seus links de pagamento." />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <Field label="Nome do produto" htmlFor="produto-nome">
            <Input id="produto-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Curso de Marketing" />
          </Field>
          <Field label="Preço (R$)" htmlFor="produto-preco">
            <Input id="produto-preco" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0,00" className="tabular-nums" />
          </Field>
          <Button variant="brand" onClick={() => criar.mutate()} disabled={!name || !price || criar.isPending}>
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Adicionar
          </Button>
        </div>
        <Field label="Descrição" optional htmlFor="produto-descricao" className="mt-4">
          <Textarea id="produto-descricao" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </Field>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : produtos.length === 0 ? (
        <EmptyState icon={Package} title="Nenhum produto ainda" description="Crie seu primeiro produto acima." />
      ) : (
        <ul className="space-y-2">
          {produtos.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div><p className="font-semibold text-foreground">{p.name}</p>{p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}</div>
              <div className="flex items-center gap-3">
                <span className="font-semibold tabular-nums text-foreground">{brl(p.priceCents)}</span>
                <button onClick={() => arquivar.mutate(p.id)} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted" title="Excluir"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
