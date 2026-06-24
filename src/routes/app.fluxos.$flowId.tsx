import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, Rocket } from "lucide-react";
import { toast } from "sonner";
import { obterFlowFn, salvarRascunhoFn, publicarFlowFn } from "@/lib/api/flow.functions";
import { FlowCanvas } from "@/components/flow/FlowCanvas";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import type { FlowGraph, FlowNode, FlowEdge } from "@/domain/flow/node-schema";

export const Route = createFileRoute("/app/fluxos/$flowId")({
  component: BuilderPage,
});

function BuilderPage() {
  const { flowId } = Route.useParams();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["flow", flowId],
    queryFn: () => obterFlowFn({ data: { flowId } }),
  });
  const [graph, setGraph] = useState<FlowGraph | null>(null);

  // `obterFlowFn` retorna `draft.nodesJson`/`draft.edgesJson` tipados como JSON
  // genérico (serialização do TanStack Start — ver flow.functions.ts), mas o
  // shape em runtime é exatamente FlowNode[]/FlowEdge[]; cast local necessário.
  // Memoizado em `data` (não recriado a cada render) para que o `useEffect` de
  // FlowCanvas só re-sincronize quando o fetch realmente trouxer dados novos,
  // não a cada re-render do componente pai.
  const current: FlowGraph | null = useMemo(
    () =>
      data
        ? {
            nodes: data.draft.nodesJson as unknown as FlowNode[],
            edges: data.draft.edgesJson as unknown as FlowEdge[],
          }
        : null,
    [data],
  );

  const salvar = useMutation({
    mutationFn: () => {
      const g = graph ?? current;
      if (!g) throw new Error("Fluxo ainda não carregado");
      return salvarRascunhoFn({ data: { flowId, nodes: g.nodes, edges: g.edges } });
    },
    onSuccess: () => {
      toast.success("Rascunho salvo");
      qc.invalidateQueries({ queryKey: ["flow", flowId] });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao salvar"),
  });
  const publicar = useMutation({
    mutationFn: () => publicarFlowFn({ data: { flowId } }),
    onSuccess: () => {
      toast.success("Fluxo publicado!");
      qc.invalidateQueries({ queryKey: ["flow", flowId] });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Fluxo inválido"),
  });

  if (isLoading || !data || !current)
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <PageHeader
          title={String(data.flow.name)}
          subtitle={`Versão ${String(data.draft.versionNumber)} · ${String(data.flow.status)}`}
        />
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              await salvar.mutateAsync();
            }}
            disabled={salvar.isPending}
          >
            <Save className="size-4 mr-1" /> Salvar
          </Button>
          <Button
            onClick={async () => {
              await salvar.mutateAsync();
              await publicar.mutateAsync();
            }}
            disabled={publicar.isPending}
          >
            <Rocket className="size-4 mr-1" /> Publicar
          </Button>
        </div>
      </div>
      <FlowCanvas initial={current} onChange={setGraph} />
    </div>
  );
}
