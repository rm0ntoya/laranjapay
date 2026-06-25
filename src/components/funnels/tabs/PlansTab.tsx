import type { FunnelConfig } from "@/domain/funnel/config-types";
import { PlanEditorList } from "@/components/funnels/shared/PlanEditorList";

export function PlansTab({
  config,
  onChange,
  funnelId,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
  funnelId?: string;
}) {
  return (
    <PlanEditorList
      plans={config.plans}
      onChange={(plans) => onChange({ ...config, plans })}
      max={10}
      funnelId={funnelId}
    />
  );
}
