import { useState } from "react";
import type { FunnelConfig, OfferSequenceConfig } from "@/domain/funnel/config-types";
import { Button } from "@/components/ui/button";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { OfferSequenceEditor } from "@/components/funnels/shared/OfferSequenceEditor";
import { newOfferSequence } from "@/components/funnels/tabs/UpsellTab";

const MAX_SEQUENCES = 20;

type SubTab = "general" | "pixGenerated";

export function DownsellTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const d = config.downsell;
  const [subTab, setSubTab] = useState<SubTab>("general");
  const set = (patch: Partial<typeof d>) => onChange({ ...config, downsell: { ...d, ...patch } });

  const key: "generalSequences" | "pixGeneratedSequences" =
    subTab === "general" ? "generalSequences" : "pixGeneratedSequences";
  const sequences = d[key];
  const setSequence = (i: number, patch: Partial<OfferSequenceConfig>) =>
    set({ [key]: sequences.map((s, j) => (j === i ? { ...s, ...patch } : s)) } as Partial<
      typeof d
    >);
  const removeSequence = (i: number) =>
    set({ [key]: sequences.filter((_, j) => j !== i) } as Partial<typeof d>);

  return (
    <div className="space-y-4">
      <ToggleCard
        title="Downsell"
        description="Ofertas alternativas exibidas quando o cliente recusa."
        enabled={d.enabled}
        onToggle={(enabled) => set({ enabled })}
      >
        <div className="space-y-4">
          <div className="flex gap-1 rounded-xl border border-white/[0.08] p-1">
            <button
              onClick={() => setSubTab("general")}
              className={
                subTab === "general"
                  ? "rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
                  : "rounded-lg px-3 py-2 text-sm text-white/50 hover:bg-white/[0.05]"
              }
            >
              Geral
            </button>
            <button
              onClick={() => setSubTab("pixGenerated")}
              className={
                subTab === "pixGenerated"
                  ? "rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
                  : "rounded-lg px-3 py-2 text-sm text-white/50 hover:bg-white/[0.05]"
              }
            >
              PIX Gerado
            </button>
          </div>

          {sequences.map((s, i) => (
            <OfferSequenceEditor
              key={s.id}
              sequence={s}
              plans={[...config.plans, ...(config.upsellPlans ?? [])]}
              onChange={(patch) => setSequence(i, patch)}
              onRemove={() => removeSequence(i)}
              showRepeat={subTab === "general"}
            />
          ))}
          {sequences.length < MAX_SEQUENCES && (
            <Button
              variant="outline"
              onClick={() =>
                set({ [key]: [...sequences, newOfferSequence()] } as Partial<typeof d>)
              }
            >
              + Sequência
            </Button>
          )}
        </div>
      </ToggleCard>
    </div>
  );
}
