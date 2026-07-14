import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Workflow,
  Plus,
  ChevronRight,
  Layers,
  CheckCircle2,
  FileEdit,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { listFunnelsFn, createFunnelFn } from "@/lib/api/funnel.functions";
import { Banner } from "@/components/ui-pro/glass/Banner";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";

export const Route = createFileRoute("/app/meus-fluxos/")({
  head: () => ({ meta: [{ title: "Meus Fluxos — LaranjaPay" }] }),
  component: MeusFluxosPage,
});

const STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho",
  active: "Ativo",
  paused: "Pausado",
  archived: "Arquivado",
};
const STATUS_CLASS: Record<string, string> = {
  draft: "bg-white/[0.08] text-white/45",
  active: "bg-emerald-500/15 text-emerald-400",
  paused: "bg-[#ffb566]/15 text-[#ffb566]",
  archived: "bg-white/[0.05] text-white/30",
};

function MeusFluxosPage() {
  const qc = useQueryClient();
  const { data: funnels = [], isLoading } = useQuery({
    queryKey: ["funnels"],
    queryFn: () => listFunnelsFn(),
  });
  const [nome, setNome] = useState("");
  const criar = useMutation({
    mutationFn: () => createFunnelFn({ data: { name: nome.trim() } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["funnels"] });
      setNome("");
      toast.success("Funil criado");
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });

  function submitCriar() {
    if (!nome.trim() || criar.isPending) return;
    criar.mutate();
  }

  const totalFunnels = funnels.length;
  const activeFunnels = funnels.filter((f) => f.status === "active").length;
  const draftFunnels = funnels.filter((f) => f.status === "draft").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <SectionLabel>Automação</SectionLabel>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">
          Meus Fluxos
        </h2>
        <p className="mt-1.5 text-sm text-white/55">
          Monte a jornada de venda completa do seu bot no Telegram: boas-vindas, planos,
          cobrança PIX e entrega automática.
        </p>
      </div>

      <Banner
        src="/images/fluxos-banner.png"
        alt="Pintura de dois homens cochichando, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Venda no automático</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
          Um funil, zero atendimento manual
        </h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Boas-vindas, planos, upsell, cobrança e entrega — tudo rodando sozinho dentro do
          seu bot.
        </p>
      </Banner>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <Layers className="h-3 w-3" /> Total de funis
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-white">{totalFunnels}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <CheckCircle2 className="h-3 w-3" /> Ativos
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-400">
            {activeFunnels}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <FileEdit className="h-3 w-3" /> Rascunhos
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-white/60">
            {draftFunnels}
          </p>
        </div>
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <div className="mb-4 flex items-center gap-2">
          <Plus className="h-4 w-4 text-[#ff8a3d]" />
          <h3 className="text-sm font-semibold text-white">Novo funil</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
              Nome do funil
            </label>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitCriar()}
              placeholder="Ex.: Funil VIP"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />
          </div>
          <button
            onClick={submitCriar}
            disabled={!nome.trim() || criar.isPending}
            className="flex h-11 items-center gap-2 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:pointer-events-none disabled:opacity-40"
          >
            {criar.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Plus className="h-4 w-4" /> Criar funil
              </>
            )}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10">
          <Loader2 className="size-6 animate-spin text-white/40" />
        </div>
      ) : funnels.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
          <Workflow className="mx-auto h-8 w-8 text-white/20" />
          <p className="mt-3 text-sm font-medium text-white/60">Nenhum funil ainda</p>
          <p className="mt-1 text-[13px] text-white/35">Crie seu primeiro funil acima.</p>
        </div>
      ) : (
        <div className="grid gap-2.5">
          <AnimatePresence initial={false}>
            {funnels.map((f) => {
              const status = f.status as string;
              const isActive = status === "active";
              const plansCount =
                (f.configJson as { plans?: unknown[] } | undefined)?.plans?.length ?? 0;
              return (
                <motion.div
                  key={f.id as string}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <Link
                    to="/app/meus-fluxos/$funnelId"
                    params={{ funnelId: f.id as string }}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/[0.15]"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-white/[0.06] text-white/45"
                        }`}
                      >
                        <Workflow className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-white/90">{f.name as string}</p>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
                              STATUS_CLASS[status] ?? STATUS_CLASS.draft
                            }`}
                          >
                            {STATUS_LABEL[status] ?? status}
                          </span>
                        </div>
                        <p className="text-[13px] text-white/45">
                          {plansCount} plano{plansCount === 1 ? "" : "s"} configurado
                          {plansCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
                  </Link>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
