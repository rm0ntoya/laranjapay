import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Workflow, Loader2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { listFunnelsFn, createFunnelFn } from "@/lib/api/funnel.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/meus-fluxos/")({
  head: () => ({ meta: [{ title: "Meus Fluxos — LaranjaPay" }] }),
  component: MeusFluxosPage,
});

function MeusFluxosPage() {
  const qc = useQueryClient();
  const { data: funnels = [], isLoading } = useQuery({
    queryKey: ["funnels"],
    queryFn: () => listFunnelsFn(),
  });
  const [name, setName] = useState("");
  const criar = useMutation({
    mutationFn: () => createFunnelFn({ data: { name } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["funnels"] });
      setName("");
      toast.success("Funil criado");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  return (
    <div className="space-y-6">
      <PageHeader
        title="Meus Fluxos"
        subtitle="Crie funis de venda no Telegram, estilo SharkBot."
      />
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Nome do funil" htmlFor="funnel-nome">
            <Input
              id="funnel-nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Funil VIP"
            />
          </Field>
          <Button disabled={!name || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? <Loader2 className="size-4 animate-spin" /> : "Criar funil"}
          </Button>
        </div>
      </div>
      {isLoading ? (
        <div className="flex justify-center p-10">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : funnels.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="Nenhum funil"
          description="Crie seu primeiro funil acima."
        />
      ) : (
        <ul className="grid gap-3">
          {funnels.map((f) => (
            <li key={f.id as string}>
              <Link
                to="/app/meus-fluxos/$funnelId"
                params={{ funnelId: f.id as string }}
                className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between hover:border-primary/50 transition"
              >
                <div>
                  <p className="font-medium flex items-center gap-2">
                    <Workflow className="size-4" /> {f.name as string}
                  </p>
                  <p className="text-sm text-muted-foreground">{f.status as string}</p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
