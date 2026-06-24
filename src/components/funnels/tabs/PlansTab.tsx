import { nanoid } from "nanoid";
import type { FunnelConfig, PlanConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/funnels/shared/MoneyInput";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

const DURATIONS: PlanConfig["duration"][] = [
  "single",
  "daily",
  "weekly",
  "monthly",
  "quarterly",
  "semiannual",
  "annual",
  "lifetime",
];
function newPlan(): PlanConfig {
  return {
    id: nanoid(8),
    name: "",
    priceCents: 500,
    duration: "monthly",
    buttonColor: "default",
    deliveryMode: "default",
    delivery: null,
    customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: "random" },
  };
}
export function PlansTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const plans = config.plans;
  const setPlan = (i: number, patch: Partial<PlanConfig>) =>
    onChange({ ...config, plans: plans.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  return (
    <div className="space-y-4">
      {plans.map((p, i) => (
        <div key={p.id} className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-medium">Plano {i + 1}</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ ...config, plans: plans.filter((_, j) => j !== i) })}
            >
              Remover
            </Button>
          </div>
          <Field label="Nome" htmlFor="">
            <Input value={p.name} onChange={(e) => setPlan(i, { name: e.target.value })} />
          </Field>
          <Field label="Preço" htmlFor="">
            <MoneyInput
              valueCents={p.priceCents}
              onChange={(priceCents) => setPlan(i, { priceCents })}
            />
          </Field>
          <Field label="Duração" htmlFor="">
            <select
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={p.duration}
              onChange={(e) => setPlan(i, { duration: e.target.value as PlanConfig["duration"] })}
            >
              {DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
          <ToggleCard
            title="Entrega personalizada"
            enabled={p.deliveryMode === "custom"}
            onToggle={(on) =>
              setPlan(i, {
                deliveryMode: on ? "custom" : "default",
                delivery: on ? (p.delivery ?? { type: "message", message: "" }) : null,
              })
            }
          >
            {p.delivery && (
              <DeliverySelector
                value={p.delivery}
                onChange={(delivery) => setPlan(i, { delivery })}
              />
            )}
          </ToggleCard>
          <ToggleCard
            title="Variação de preço"
            description="Preço único por cliente (antifraude)."
            enabled={p.priceVariation.enabled}
            onToggle={(enabled) => setPlan(i, { priceVariation: { ...p.priceVariation, enabled } })}
          >
            <Field label="Variação (centavos)" htmlFor="">
              <Input
                type="number"
                value={String(p.priceVariation.amountCents)}
                onChange={(e) =>
                  setPlan(i, {
                    priceVariation: { ...p.priceVariation, amountCents: Number(e.target.value) },
                  })
                }
              />
            </Field>
            <select
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={p.priceVariation.direction}
              onChange={(e) =>
                setPlan(i, {
                  priceVariation: {
                    ...p.priceVariation,
                    direction: e.target.value as "random" | "increase" | "decrease",
                  },
                })
              }
            >
              <option value="random">Aleatória</option>
              <option value="increase">Aumentar</option>
              <option value="decrease">Diminuir</option>
            </select>
          </ToggleCard>
        </div>
      ))}
      {plans.length < 10 && (
        <Button
          variant="outline"
          onClick={() => onChange({ ...config, plans: [...plans, newPlan()] })}
        >
          + Plano
        </Button>
      )}
    </div>
  );
}
