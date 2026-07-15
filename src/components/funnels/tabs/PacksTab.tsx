import { nanoid } from "nanoid";
import type { FunnelConfig, PackConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/funnels/shared/MoneyInput";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { MediaUploader } from "@/components/funnels/shared/MediaUploader";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

function newPack(): PackConfig {
  return {
    id: nanoid(8),
    enabled: true,
    name: "",
    priceCents: 500,
    description: "",
    media: [],
    delivery: { type: "message", message: "" },
    buttonText: "Comprar",
  };
}

export function PacksTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const packs = config.packs;
  const setPacks = (patch: Partial<typeof packs>) =>
    onChange({ ...config, packs: { ...packs, ...patch } });
  const setItem = (i: number, patch: Partial<PackConfig>) =>
    setPacks({ items: packs.items.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

  return (
    <div className="space-y-4">
      <ToggleCard
        title="Packs"
        description="Produtos avulsos (venda única, sem assinatura)."
        enabled={packs.enabled}
        onToggle={(enabled) => setPacks({ enabled })}
      >
        {packs.items.map((p, i) => (
          <div key={p.id} className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-medium">Pack {i + 1}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPacks({ items: packs.items.filter((_, j) => j !== i) })}
              >
                Remover
              </Button>
            </div>
            <ToggleCard
              title="Ativo"
              enabled={p.enabled}
              onToggle={(enabled) => setItem(i, { enabled })}
            >
              <Field label="Nome" htmlFor="">
                <Input value={p.name} onChange={(e) => setItem(i, { name: e.target.value })} />
              </Field>
              <Field label="Preço" htmlFor="">
                <MoneyInput
                  valueCents={p.priceCents}
                  onChange={(priceCents) => setItem(i, { priceCents })}
                />
              </Field>
              <Field label="Descrição" htmlFor="">
                <Textarea
                  value={p.description}
                  onChange={(e) => setItem(i, { description: e.target.value })}
                />
              </Field>
              <Field label="Mídia" htmlFor="">
                <MediaUploader value={p.media} onChange={(media) => setItem(i, { media })} />
              </Field>
              <Field label="Texto do botão" htmlFor="">
                <Input
                  value={p.buttonText}
                  onChange={(e) => setItem(i, { buttonText: e.target.value })}
                />
              </Field>
              <Field label="Entrega" htmlFor="">
                <DeliverySelector
                  value={p.delivery}
                  onChange={(delivery) => setItem(i, { delivery })}
                />
              </Field>
            </ToggleCard>
          </div>
        ))}
        {packs.items.length < 20 && (
          <Button
            variant="outline"
            onClick={() => setPacks({ items: [...packs.items, newPack()] })}
          >
            + Pack
          </Button>
        )}
      </ToggleCard>
    </div>
  );
}
