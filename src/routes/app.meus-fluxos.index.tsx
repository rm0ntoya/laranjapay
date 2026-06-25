import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Workflow, Loader2, ChevronRight, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import { listFunnelsFn, createFunnelFn } from "@/lib/api/funnel.functions";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { FunnelStatusBadge } from "@/components/funnels/shared/FunnelStatusBadge";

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

  const totalFunnels = funnels.length;
  const activeFunnels = funnels.filter((f) => f.status === "active").length;
  const draftFunnels = funnels.filter((f) => f.status === "draft").length;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-6">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-[0.12]"
          style={{ background: "var(--gradient-brand)" }}
        />
        <div className="relative flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-lp-orange/15 text-lp-orange-light">
            <Workflow className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-foreground">Meus Fluxos</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Monte a jornada de venda completa do seu bot no Telegram: boas-vindas, planos,
              cobrança PIX e entrega automática.
            </p>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-2xl font-bold text-foreground">{totalFunnels}</p>
          <p className="text-xs text-muted-foreground">Total de funis</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-2xl font-bold text-success">{activeFunnels}</p>
          <p className="text-xs text-muted-foreground">Ativos</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-2xl font-bold text-muted-foreground">{draftFunnels}</p>
          <p className="text-xs text-muted-foreground">Rascunhos</p>
        </div>
      </div>

      {/* Criar funil */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex items-center gap-2">
          <PlusCircle className="h-4 w-4 text-lp-orange-light" />
          <h3 className="text-sm font-semibold text-foreground">Novo funil</h3>
        </div>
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
          {funnels.map((f) => {
            const status = f.status as string;
            const isActive = status === "active";
            const plansCount =
              (f.configJson as { plans?: unknown[] } | undefined)?.plans?.length ?? 0;
            return (
              <li key={f.id as string}>
                <Link
                  to="/app/meus-fluxos/$funnelId"
                  params={{ funnelId: f.id as string }}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 transition hover:border-lp-orange-light/40 hover:shadow-soft"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-full",
                        isActive ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
                      )}
                    >
                      <Workflow className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{f.name as string}</p>
                        <FunnelStatusBadge status={status} />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {plansCount} plano(s) configurado(s)
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
