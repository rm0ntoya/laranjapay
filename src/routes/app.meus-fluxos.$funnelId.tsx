import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  MessageSquareText,
  ListChecks,
  ArrowUpCircle,
  ArrowDownCircle,
  PackagePlus,
  Trophy,
  Wallet,
  RefreshCw,
  MousePointerClick,
  LineChart,
  Workflow,
  ChevronDown,
  Check,
  Loader2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  getFunnelFn,
  updateFunnelConfigFn,
  updateFunnelStatusFn,
} from "@/lib/api/funnel.functions";
import { BotsTab } from "@/components/funnels/tabs/BotsTab";
import { WelcomeTab } from "@/components/funnels/tabs/WelcomeTab";
import { PlansTab } from "@/components/funnels/tabs/PlansTab";
import { OrderBumpTab } from "@/components/funnels/tabs/OrderBumpTab";
import { UpsellTab } from "@/components/funnels/tabs/UpsellTab";
import { DownsellTab } from "@/components/funnels/tabs/DownsellTab";
import { PacksTab } from "@/components/funnels/tabs/PacksTab";
import { RankingTab } from "@/components/funnels/tabs/RankingTab";
import { PaymentTab } from "@/components/funnels/tabs/PaymentTab";
import { SubscriptionTab } from "@/components/funnels/tabs/SubscriptionTab";
import { ButtonsTab } from "@/components/funnels/tabs/ButtonsTab";
import { ConversionsTab } from "@/components/funnels/tabs/ConversionsTab";
import { AiModeTab } from "@/components/funnels/tabs/AiModeTab";
import type { FunnelTabKey } from "@/components/funnels/FunnelTabs";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";

export const Route = createFileRoute("/app/meus-fluxos/$funnelId")({
  component: FunnelEditor,
});

type FunnelStatus = "draft" | "active" | "paused" | "archived";

const STATUS_LABEL: Record<FunnelStatus, string> = {
  draft: "Rascunho",
  active: "Ativo",
  paused: "Pausado",
  archived: "Arquivado",
};

const TABS: { key: FunnelTabKey; label: string; icon: LucideIcon }[] = [
  { key: "bots", label: "Bots", icon: Bot },
  { key: "welcome", label: "Boas-vindas", icon: MessageSquareText },
  { key: "plans", label: "Planos", icon: ListChecks },
  { key: "orderBump", label: "Order Bump", icon: PackagePlus },
  { key: "upsell", label: "Upsell", icon: ArrowUpCircle },
  { key: "downsell", label: "Downsell", icon: ArrowDownCircle },
  { key: "packs", label: "Packs", icon: PackagePlus },
  { key: "payment", label: "Pagamento", icon: Wallet },
  { key: "subscription", label: "Assinatura", icon: RefreshCw },
  { key: "ranking", label: "Top Assinantes", icon: Trophy },
  { key: "buttons", label: "Botões", icon: MousePointerClick },
  { key: "aiMode", label: "Modo IA", icon: Sparkles },
  { key: "conversions", label: "Conversões", icon: LineChart },
];

function FunnelEditor() {
  const { funnelId } = Route.useParams();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["funnel", funnelId],
    queryFn: () => getFunnelFn({ data: { funnelId } }),
  });
  const initial = useMemo(
    () => (data ? normalizeFunnelConfig(data.configJson) : null),
    [data],
  );
  const [config, setConfig] = useState<FunnelConfig | null>(null);
  const [tab, setTab] = useState<FunnelTabKey>("bots");
  const [statusOpen, setStatusOpen] = useState(false);
  const current = config ?? initial;
  const dirty = !!config && JSON.stringify(config) !== JSON.stringify(initial);

  const salvar = useMutation({
    mutationFn: () => updateFunnelConfigFn({ data: { funnelId, config: current } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["funnel", funnelId] });
      setConfig(null);
      toast.success("Configuração salva");
    },
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha ao salvar"),
  });
  const mudarStatus = useMutation({
    mutationFn: (status: FunnelStatus) =>
      updateFunnelStatusFn({ data: { funnelId, status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["funnel", funnelId] }),
  });

  if (isLoading || !data || !current)
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="size-6 animate-spin text-white/40" />
      </div>
    );

  const onChange = (next: FunnelConfig) => setConfig(next);
  const status = data.status as string;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
            <Workflow className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              {data.name as string}
            </h2>
            <p className="text-[13px] text-white/45">{TABS.length} etapas configuráveis</p>
          </div>
        </div>

        <div className="relative">
          <button
            onClick={() => setStatusOpen((v) => !v)}
            className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] px-4 text-[13px] font-medium text-white/80 transition-colors hover:border-white/25"
          >
            {STATUS_LABEL[status as FunnelStatus] ?? status}{" "}
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {statusOpen && (
            <div className="absolute right-0 z-20 mt-1.5 w-44 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0a0705] shadow-xl">
              {(Object.keys(STATUS_LABEL) as FunnelStatus[]).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    mudarStatus.mutate(s);
                    setStatusOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13px] text-white/75 hover:bg-white/[0.06]"
                >
                  {STATUS_LABEL[s]}
                  {status === s && <Check className="h-3.5 w-3.5 text-[#ff8a3d]" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Save bar */}
      <div className="sticky top-0 z-10 flex items-center justify-between rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3 backdrop-blur">
        <p className="text-[13px] text-white/50">
          {dirty ? "Alterações não salvas." : "Tudo salvo."}
        </p>
        <button
          onClick={() => salvar.mutate()}
          disabled={!dirty || salvar.isPending}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-gradient-brand px-4 text-[13px] font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:pointer-events-none disabled:opacity-40"
        >
          {salvar.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Salvar configuração
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 overflow-x-auto rounded-xl border border-white/[0.08] bg-white/[0.02] p-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors ${
                tab === t.key
                  ? "bg-[#ff6a00] text-white"
                  : "text-white/55 hover:bg-white/[0.04] hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        {tab === "bots" && (
          <BotsTab funnelId={funnelId} config={current} onChange={onChange} />
        )}
        {tab === "welcome" && <WelcomeTab config={current} onChange={onChange} />}
        {tab === "plans" && (
          <PlansTab config={current} onChange={onChange} funnelId={funnelId} />
        )}
        {tab === "orderBump" && <OrderBumpTab config={current} onChange={onChange} />}
        {tab === "upsell" && (
          <UpsellTab config={current} onChange={onChange} funnelId={funnelId} />
        )}
        {tab === "downsell" && <DownsellTab config={current} onChange={onChange} />}
        {tab === "packs" && <PacksTab config={current} onChange={onChange} />}
        {tab === "payment" && <PaymentTab config={current} onChange={onChange} />}
        {tab === "subscription" && (
          <SubscriptionTab config={current} onChange={onChange} />
        )}
        {tab === "ranking" && <RankingTab config={current} onChange={onChange} />}
        {tab === "buttons" && <ButtonsTab config={current} onChange={onChange} />}
        {tab === "aiMode" && (
          <AiModeTab
            funnelId={funnelId}
            config={current}
            onChange={onChange}
            aiModeEnabled={!!data.aiModeEnabled}
            aiApiKeyConfigured={!!data.aiApiKeyConfigured}
            onRemoteChange={() => qc.invalidateQueries({ queryKey: ["funnel", funnelId] })}
          />
        )}
        {tab === "conversions" && <ConversionsTab funnelId={funnelId} />}
      </div>
    </div>
  );
}
