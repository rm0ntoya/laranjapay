import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Trash2, Loader2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, criarProdutoFn, arquivarProdutoFn } from "@/lib/api/product.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/produtos/")({
  head: () => ({ meta: [{ title: "Produtos — LaranjaPay" }] }),
  component: ProdutosPage,
});

function ProdutosPage() {
  const qc = useQueryClient();
  const { data: produtos = [], isLoading } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const criar = useMutation({
    mutationFn: () => criarProdutoFn({ data: { name, description: description || undefined } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["produtos"] }); setName(""); setDescription(""); toast.success("Produto criado — defina o preço na tela do produto"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  const arquivar = useMutation({ mutationFn: (id: string) => arquivarProdutoFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["produtos"] }) });

  return (
    <div className="space-y-6">
      <PageHeader title="Produtos" subtitle="Crie produtos e defina ofertas (preços) para vincular aos seus links." />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Nome do produto" htmlFor="produto-nome">
            <Input id="produto-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Curso de Marketing Digital" />
          </Field>
          <Button variant="brand" onClick={() => criar.mutate()} disabled={!name || criar.isPending}>
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Criar produto
          </Button>
        </div>
        <Field label="Descrição" optional htmlFor="produto-descricao" className="mt-4">
          <Textarea id="produto-descricao" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </Field>
        <p className="mt-2 text-xs text-muted-foreground">O preço é definido na tela do produto, como uma Oferta — você pode criar mais de uma oferta por produto.</p>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : produtos.length === 0 ? (
        <EmptyState icon={Package} title="Nenhum produto ainda" description="Crie seu primeiro produto acima." />
      ) : (
        <ul className="space-y-2">
          {produtos.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <Link to="/app/produtos/$id" params={{ id: p.id }} className="flex flex-1 items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-muted text-muted-foreground"><Package className="h-5 w-5" /></div>
                <div>
                  <p className="font-semibold text-foreground">{p.name}</p>
                  {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
                </div>
              </Link>
              <div className="flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); arquivar.mutate(p.id); }} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted" title="Arquivar"><Trash2 className="h-4 w-4" /></button>
                <Link to="/app/produtos/$id" params={{ id: p.id }} className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><ChevronRight className="h-4 w-4" /></Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
