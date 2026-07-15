import type { FunnelConfig, OrderBumpOfferConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { MoneyInput } from "@/components/funnels/shared/MoneyInput";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { MediaUploader } from "@/components/funnels/shared/MediaUploader";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

function OfferCard({
  title,
  description,
  offer,
  onChange,
  withDelivery = true,
}: {
  title: string;
  description?: string;
  offer: OrderBumpOfferConfig;
  onChange: (patch: Partial<OrderBumpOfferConfig>) => void;
  withDelivery?: boolean;
}) {
  return (
    <ToggleCard
      title={title}
      description={description}
      enabled={offer.enabled}
      onToggle={(enabled) => onChange({ enabled })}
    >
      <Field label="Nome" htmlFor="">
        <Input value={offer.name} onChange={(e) => onChange({ name: e.target.value })} />
      </Field>
      <Field label="Preço" htmlFor="">
        <MoneyInput
          valueCents={offer.priceCents}
          onChange={(priceCents) => onChange({ priceCents })}
        />
      </Field>
      <Field label="Descrição" htmlFor="">
        <Textarea
          value={offer.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </Field>
      <Field label="Mensagem da oferta (CTA)" htmlFor="" optional>
        <Textarea
          value={offer.ctaMessage ?? ""}
          onChange={(e) => onChange({ ctaMessage: e.target.value || null })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Texto botão aceitar" htmlFor="">
          <Input
            value={offer.acceptButtonText}
            onChange={(e) => onChange({ acceptButtonText: e.target.value })}
          />
        </Field>
        <Field label="Texto botão recusar" htmlFor="">
          <Input
            value={offer.refuseButtonText}
            onChange={(e) => onChange({ refuseButtonText: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Mídia" htmlFor="">
        <MediaUploader value={offer.media} onChange={(media) => onChange({ media })} />
      </Field>
      {withDelivery && (
        <ToggleCard
          title="Entrega personalizada"
          enabled={offer.delivery !== null}
          onToggle={(on) =>
            onChange({ delivery: on ? (offer.delivery ?? { type: "message", message: "" }) : null })
          }
        >
          {offer.delivery && (
            <DeliverySelector
              value={offer.delivery}
              onChange={(delivery) => onChange({ delivery })}
            />
          )}
        </ToggleCard>
      )}
    </ToggleCard>
  );
}

export function OrderBumpTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const ob = config.orderBump;
  const set = (patch: Partial<typeof ob>) =>
    onChange({ ...config, orderBump: { ...ob, ...patch } });
  const setOffer = (
    key: "initial" | "upsell" | "downsell" | "packs",
    patch: Partial<OrderBumpOfferConfig>,
  ) => set({ [key]: { ...ob[key], ...patch } } as Partial<typeof ob>);

  return (
    <div className="space-y-4">
      <OfferCard
        title="Order Bump inicial"
        description="Oferta exibida durante a compra do plano."
        offer={ob.initial}
        onChange={(patch) => setOffer("initial", patch)}
      />

      <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
        <p className="font-medium">Reutilizar oferta inicial em</p>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={ob.reuseInitialIn.upsell}
              onCheckedChange={(v) => set({ reuseInitialIn: { ...ob.reuseInitialIn, upsell: v } })}
            />
            Upsell
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={ob.reuseInitialIn.downsell}
              onCheckedChange={(v) =>
                set({ reuseInitialIn: { ...ob.reuseInitialIn, downsell: v } })
              }
            />
            Downsell
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={ob.reuseInitialIn.packs}
              onCheckedChange={(v) => set({ reuseInitialIn: { ...ob.reuseInitialIn, packs: v } })}
            />
            Packs
          </label>
        </div>
      </div>

      {!ob.reuseInitialIn.upsell && (
        <OfferCard
          title="Order Bump no Upsell"
          offer={ob.upsell}
          onChange={(patch) => setOffer("upsell", patch)}
        />
      )}
      {!ob.reuseInitialIn.downsell && (
        <OfferCard
          title="Order Bump no Downsell"
          offer={ob.downsell}
          onChange={(patch) => setOffer("downsell", patch)}
        />
      )}
      {!ob.reuseInitialIn.packs && (
        <OfferCard
          title="Order Bump nos Packs"
          offer={ob.packs}
          onChange={(patch) => setOffer("packs", patch)}
        />
      )}
    </div>
  );
}
