import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Workflow, Loader2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { listarFlowsFn, criarFlowFn } from "@/lib/api/flow.functions";
import { listarBotsFn } from "@/lib/api/telegram-bot.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/fluxos/")({
  validateSearch: z.object({ botId: z.string().uuid().optional() }),
  head: () => ({ meta: [{ title: "Fluxos — LaranjaPay" }] }),
  component: FluxosPage,
});

function FluxosPage() {
  const { botId } = Route.useSearch();
  const qc = useQueryClient();
  const { data: bots = [] } = useQuery({ queryKey: ["bots"], queryFn: () => listarBotsFn() });
  const { data: flows = [], isLoading } = useQuery({
    queryKey: ["flows", botId],
    queryFn: () => listarFlowsFn({ data: { botId } }),
  });
  const [name, setName] = useState("");
  const [selectedBot, setSelectedBot] = useState(botId ?? "");

  const criar = useMutation({
    mutationFn: () => criarFlowFn({ data: { botId: selectedBot, name } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flows"] });
      setName("");
      toast.success("Fluxo criado");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fluxos"
        subtitle="Automações visuais do seu bot. Crie um fluxo e edite no construtor."
      />

      <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Bot" htmlFor="flow-bot">
            <select
              id="flow-bot"
              className="h-10 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3"
              value={selectedBot}
              onChange={(e) => setSelectedBot(e.target.value)}
            >
              <option value="">Selecione…</option>
              {bots.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nome do fluxo" htmlFor="flow-nome">
            <Input
              id="flow-nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Venda Grupo VIP"
            />
          </Field>
          <Button
            disabled={!selectedBot || !name || criar.isPending}
            onClick={() => criar.mutate()}
          >
            {criar.isPending ? <Loader2 className="size-4 animate-spin" /> : "Criar fluxo"}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10">
          <Loader2 className="size-6 animate-spin text-white/50" />
        </div>
      ) : flows.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="Nenhum fluxo"
          description="Crie um fluxo acima para abrir o construtor visual."
        />
      ) : (
        <ul className="grid gap-3">
          {flows.map((f) => (
            <li key={f.id}>
              <Link
                to="/app/fluxos/$flowId"
                params={{ flowId: f.id }}
                className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 flex items-center justify-between hover:border-primary/50 transition"
              >
                <div>
                  <p className="font-medium flex items-center gap-2">
                    <Workflow className="size-4" /> {f.name}
                  </p>
                  <p className="text-sm text-white/50">{f.status}</p>
                </div>
                <ChevronRight className="size-4 text-white/50" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
