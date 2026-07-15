import type { OfferSequenceConfig, PlanConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { MediaUploader } from "@/components/funnels/shared/MediaUploader";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";

export function OfferSequenceEditor({
  sequence,
  plans,
  onChange,
  onRemove,
  showRepeat = false,
}: {
  sequence: OfferSequenceConfig;
  plans: PlanConfig[];
  onChange: (patch: Partial<OfferSequenceConfig>) => void;
  onRemove: () => void;
  showRepeat?: boolean;
}) {
  const s = sequence;
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Switch checked={s.enabled} onCheckedChange={(enabled) => onChange({ enabled })} />
          <p className="font-medium">Sequência</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          Remover
        </Button>
      </div>
      <Field label="Atraso (minutos)" htmlFor="">
        <Input
          type="number"
          value={String(s.delayMinutes)}
          onChange={(e) => onChange({ delayMinutes: Number(e.target.value) })}
        />
      </Field>
      {showRepeat && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Repetir a cada (horas)" htmlFor="">
            <Input
              type="number"
              placeholder="Deixe vazio p/ não repetir"
              value={s.repeatEveryHours == null ? "" : String(s.repeatEveryHours)}
              onChange={(e) => {
                const v = e.target.value.trim();
                onChange({ repeatEveryHours: v === "" ? null : Math.max(1, Number(v)) });
              }}
            />
          </Field>
          <Field label="Repetir até (vezes)" htmlFor="">
            <Input
              type="number"
              value={String(s.repeatMaxTimes ?? 0)}
              onChange={(e) => onChange({ repeatMaxTimes: Math.max(0, Number(e.target.value)) })}
            />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Tipo de desconto" htmlFor="">
          <select
            className="h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm"
            value={s.discountType}
            onChange={(e) =>
              onChange({ discountType: e.target.value as OfferSequenceConfig["discountType"] })
            }
          >
            <option value="percentage">Percentual</option>
            <option value="fixed">Fixo</option>
          </select>
        </Field>
        <Field label="Valor do desconto" htmlFor="">
          <Input
            type="number"
            value={String(s.discountValue)}
            onChange={(e) => onChange({ discountValue: Number(e.target.value) })}
          />
        </Field>
      </div>
      <Field label="Mensagem" htmlFor="">
        <RichTextEditor value={s.message} onChange={(message) => onChange({ message })} />
      </Field>
      <div>
        <p className="mb-1 text-sm font-medium">Planos</p>
        <div className="flex flex-wrap gap-2">
          {plans.map((p) => {
            const checked = s.planIds.includes(p.id);
            return (
              <label
                key={p.id}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-sm"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    onChange({
                      planIds: e.target.checked
                        ? [...s.planIds, p.id]
                        : s.planIds.filter((id) => id !== p.id),
                    })
                  }
                />
                {p.name || "(sem nome)"}
              </label>
            );
          })}
          {plans.length === 0 && (
            <p className="text-sm text-white/50">Nenhum plano cadastrado.</p>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Texto botão aceitar" htmlFor="">
          <Input
            value={s.acceptButtonText}
            onChange={(e) => onChange({ acceptButtonText: e.target.value })}
          />
        </Field>
        <Field label="Texto botão recusar" htmlFor="">
          <Input
            value={s.refuseButtonText}
            onChange={(e) => onChange({ refuseButtonText: e.target.value })}
            disabled={s.hideRefuseButton}
          />
        </Field>
      </div>
      <div className="flex items-center justify-between rounded-lg border border-white/[0.08] p-3">
        <p className="text-sm">Ocultar botão de recusa</p>
        <Switch
          checked={s.hideRefuseButton}
          onCheckedChange={(hideRefuseButton) => onChange({ hideRefuseButton })}
        />
      </div>
      <Field label="Mídia" htmlFor="">
        <MediaUploader value={s.media} onChange={(media) => onChange({ media })} />
      </Field>
      <div>
        <p className="mb-1 text-sm font-medium">Entrega (opcional)</p>
        <DeliverySelector
          value={s.delivery ?? { type: "message", message: "" }}
          onChange={(delivery) => onChange({ delivery })}
        />
      </div>
    </div>
  );
}
