import type { FunnelConfig, PlanConfig } from "./config-types";

export function findPlanById(cfg: FunnelConfig, id: string): PlanConfig | undefined {
  // cfg.upsellPlans pode estar ausente em configs salvas antes do campo existir.
  return cfg.plans.find((p) => p.id === id) ?? (cfg.upsellPlans ?? []).find((p) => p.id === id);
}
