import { describe, it, expect } from "vitest";
import { findPlanById } from "./plans";
import { defaultFunnelConfig } from "./config-schema";
import type { PlanConfig } from "./config-types";

function plan(id: string, name: string): PlanConfig {
  return {
    id,
    name,
    priceCents: 1000,
    duration: "monthly",
    buttonColor: "default",
    deliveryMode: "default",
    delivery: null,
    customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: "random" },
  };
}

describe("findPlanById", () => {
  it("encontra em cfg.plans", () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = [plan("p1", "Mensal")];
    expect(findPlanById(cfg, "p1")?.name).toBe("Mensal");
  });
  it("encontra em cfg.upsellPlans quando não está em cfg.plans", () => {
    const cfg = defaultFunnelConfig();
    cfg.upsellPlans = [plan("u1", "VIP Upsell")];
    expect(findPlanById(cfg, "u1")?.name).toBe("VIP Upsell");
  });
  it("retorna undefined se não existe em nenhum dos dois", () => {
    const cfg = defaultFunnelConfig();
    expect(findPlanById(cfg, "nao-existe")).toBeUndefined();
  });
});
