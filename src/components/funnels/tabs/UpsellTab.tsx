import { nanoid } from "nanoid";
import type { FunnelConfig, OfferSequenceConfig } from "@/domain/funnel/config-types";
import { Button } from "@/components/ui/button";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { OfferSequenceEditor } from "@/components/funnels/shared/OfferSequenceEditor";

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
  };
}

export function UpsellTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const u = config.upsell;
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
              plans={config.plans}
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
    </div>
  );
}
