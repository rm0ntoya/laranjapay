import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  getFunnelFn,
  updateFunnelConfigFn,
  updateFunnelStatusFn,
} from "@/lib/api/funnel.functions";
import { FunnelHeader } from "@/components/funnels/FunnelHeader";
import { FunnelTabs, type FunnelTabKey } from "@/components/funnels/FunnelTabs";
import { FunnelSaveBar } from "@/components/funnels/FunnelSaveBar";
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
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";

export const Route = createFileRoute("/app/meus-fluxos/$funnelId")({ component: FunnelEditor });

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
  const current = config ?? initial;
  const dirty = !!config && JSON.stringify(config) !== JSON.stringify(initial);

  const salvar = useMutation({
    mutationFn: () => updateFunnelConfigFn({ data: { funnelId, config: current } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["funnel", funnelId] });
      setConfig(null);
      toast.success("Configuração salva");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao salvar"),
  });
  const mudarStatus = useMutation({
    mutationFn: (status: "draft" | "active" | "paused" | "archived") =>
      updateFunnelStatusFn({ data: { funnelId, status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["funnel", funnelId] }),
  });

  if (isLoading || !data || !current)
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  const onChange = (next: FunnelConfig) => setConfig(next);

  return (
    <div className="space-y-4">
      <FunnelHeader
        name={data.name as string}
        status={data.status as string}
        onStatusChange={(s) => mudarStatus.mutate(s)}
      />
      <FunnelSaveBar onSave={() => salvar.mutate()} saving={salvar.isPending} dirty={dirty} />
      <FunnelTabs active={tab} onChange={setTab} />
      <div>
        {tab === "bots" && <BotsTab funnelId={funnelId} config={current} onChange={onChange} />}
        {tab === "welcome" && <WelcomeTab config={current} onChange={onChange} />}
        {tab === "plans" && <PlansTab config={current} onChange={onChange} funnelId={funnelId} />}
        {tab === "orderBump" && <OrderBumpTab config={current} onChange={onChange} />}
        {tab === "upsell" && <UpsellTab config={current} onChange={onChange} funnelId={funnelId} />}
        {tab === "downsell" && <DownsellTab config={current} onChange={onChange} />}
        {tab === "packs" && <PacksTab config={current} onChange={onChange} />}
        {tab === "payment" && <PaymentTab config={current} onChange={onChange} />}
        {tab === "subscription" && <SubscriptionTab config={current} onChange={onChange} />}
        {tab === "ranking" && <RankingTab config={current} onChange={onChange} />}
        {tab === "buttons" && <ButtonsTab config={current} onChange={onChange} />}
        {tab === "conversions" && <ConversionsTab funnelId={funnelId} />}
      </div>
    </div>
  );
}
