import type { FunnelConfig } from "@/domain/funnel/config-types";
import { PlanEditorList } from "@/components/funnels/shared/PlanEditorList";

export function PlansTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  return (
    <PlanEditorList
      plans={config.plans}
      onChange={(plans) => onChange({ ...config, plans })}
      max={10}
    />
  );
}
