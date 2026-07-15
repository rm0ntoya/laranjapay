import { nanoid } from "nanoid";
import type { FunnelConfig, OfferSequenceConfig } from "@/domain/funnel/config-types";
import { Button } from "@/components/ui/button";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { OfferSequenceEditor } from "@/components/funnels/shared/OfferSequenceEditor";
import { PlanEditorList } from "@/components/funnels/shared/PlanEditorList";

const MAX_SEQUENCES = 20;

export function newOfferSequence(): OfferSequenceConfig {
  return {
    id: nanoid(8),
    enabled: true,
    media: [],
    delayMinutes: 5,
    discountType: "percentage",
    discountValue: 10,
    message: "",
    planIds: [],
    acceptButtonText: "Quero aproveitar",
    refuseButtonText: "Não, obrigado",
    hideRefuseButton: false,
    delivery: null,
    repeatEveryHours: null,
    repeatMaxTimes: 0,
  };
}

export function UpsellTab({
  config,
  onChange,
  funnelId,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
  funnelId?: string;
}) {
  const u = config.upsell;
  const upsellPlans = config.upsellPlans ?? []; // ausente em configs salvas antes do campo existir
  const set = (patch: Partial<typeof u>) => onChange({ ...config, upsell: { ...u, ...patch } });
  const setSequence = (i: number, patch: Partial<OfferSequenceConfig>) =>
    set({ sequences: u.sequences.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const removeSequence = (i: number) => set({ sequences: u.sequences.filter((_, j) => j !== i) });

  return (
    <div className="space-y-4">
      <ToggleCard
        title="Upsell"
        description="Ofertas exibidas após a compra do plano."
        enabled={u.enabled}
        onToggle={(enabled) => set({ enabled })}
      >
        <div className="space-y-4">
          {u.sequences.map((s, i) => (
            <OfferSequenceEditor
              key={s.id}
              sequence={s}
              plans={[...config.plans, ...upsellPlans]}
              onChange={(patch) => setSequence(i, patch)}
              onRemove={() => removeSequence(i)}
            />
          ))}
          {u.sequences.length < MAX_SEQUENCES && (
            <Button
              variant="outline"
              onClick={() => set({ sequences: [...u.sequences, newOfferSequence()] })}
            >
              + Sequência
            </Button>
          )}
        </div>
      </ToggleCard>
      <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5">
        <p className="mb-1 font-medium">Planos exclusivos de upsell</p>
        <p className="mb-4 text-sm text-white/50">
          Nunca aparecem em "Escolha seu plano" — só oferecidos aqui, via sequência.
        </p>
        <PlanEditorList
          plans={upsellPlans}
          onChange={(next) => onChange({ ...config, upsellPlans: next })}
          max={10}
          funnelId={funnelId}
        />
      </div>
    </div>
  );
}
