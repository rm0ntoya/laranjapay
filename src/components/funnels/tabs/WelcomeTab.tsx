import { nanoid } from "nanoid";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { MediaUploader } from "@/components/funnels/shared/MediaUploader";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";
import { TelegramPreview } from "@/components/funnels/shared/TelegramPreview";

export function WelcomeTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const w = config.welcome;
  const set = (patch: Partial<typeof w>) => onChange({ ...config, welcome: { ...w, ...patch } });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
          <Field label="Mídias (até 3)" htmlFor="">
            <MediaUploader value={w.media} onChange={(media) => set({ media })} max={3} />
          </Field>
          <Field label="Mensagem principal" htmlFor="">
            <RichTextEditor value={w.message} onChange={(message) => set({ message })} />
          </Field>
        </div>
        <ToggleCard
          title="Mensagem secundária"
          enabled={w.secondaryEnabled}
          onToggle={(secondaryEnabled) => set({ secondaryEnabled })}
        >
          <RichTextEditor
            value={w.secondaryMessage ?? ""}
            onChange={(secondaryMessage) => set({ secondaryMessage })}
          />
        </ToggleCard>
        <ToggleCard
          title="Botão CTA (ver planos)"
          enabled={w.ctaEnabled}
          onToggle={(ctaEnabled) => set({ ctaEnabled })}
        >
          <Field label="Texto do botão" htmlFor="">
            <Input value={w.ctaText} onChange={(e) => set({ ctaText: e.target.value })} />
          </Field>
        </ToggleCard>
        <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-2">
          <p className="font-medium">Botões redirect (até 3)</p>
          {w.redirectButtons.map((b, i) => (
            <div key={b.id} className="flex gap-2">
              <Input
                placeholder="Texto"
                value={b.text}
                onChange={(e) =>
                  set({
                    redirectButtons: w.redirectButtons.map((x, j) =>
                      j === i ? { ...x, text: e.target.value } : x,
                    ),
                  })
                }
              />
              <Input
                placeholder="URL"
                value={b.url}
                onChange={(e) =>
                  set({
                    redirectButtons: w.redirectButtons.map((x, j) =>
                      j === i ? { ...x, url: e.target.value } : x,
                    ),
                  })
                }
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  set({ redirectButtons: w.redirectButtons.filter((_, j) => j !== i) })
                }
              >
                X
              </Button>
            </div>
          ))}
          {w.redirectButtons.length < 3 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                set({
                  redirectButtons: [...w.redirectButtons, { id: nanoid(8), text: "", url: "" }],
                })
              }
            >
              + Botão
            </Button>
          )}
        </div>
        <ToggleCard
          title="Mini App"
          description="Prévia de comunidade/clube VIP."
          enabled={w.miniApp.enabled}
          onToggle={(enabled) => set({ miniApp: { ...w.miniApp, enabled } })}
        >
          <Field label="Nome do grupo" htmlFor="">
            <Input
              value={w.miniApp.groupName}
              onChange={(e) => set({ miniApp: { ...w.miniApp, groupName: e.target.value } })}
            />
          </Field>
          <Field label="Texto do botão final" htmlFor="">
            <Input
              value={w.miniApp.finalButtonText}
              onChange={(e) => set({ miniApp: { ...w.miniApp, finalButtonText: e.target.value } })}
            />
          </Field>
        </ToggleCard>
      </div>
      <div className="lg:sticky lg:top-16 h-fit">
        <TelegramPreview text={w.message} buttons={w.ctaEnabled ? [{ label: w.ctaText }] : []} />
      </div>
    </div>
  );
}
