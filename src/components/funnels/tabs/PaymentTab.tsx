import { useState } from "react";
import type {
  FunnelConfig,
  PaymentGeneratedTemplate,
  PaymentApprovedTemplate,
} from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { MediaUploader } from "@/components/funnels/shared/MediaUploader";
import { TelegramPreview } from "@/components/funnels/shared/TelegramPreview";

const LAYOUTS: { value: PaymentGeneratedTemplate["layout"]; label: string }[] = [
  { value: "default", label: "Padrão" },
  { value: "compact", label: "Compacto" },
  { value: "plan_confirmation", label: "Confirmação do plano" },
  { value: "pix_code_only", label: "Apenas código PIX" },
];
const selectCls = "h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm";

function ToggleRow({
  label,
  checked,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
      <p className="text-sm font-medium">{label}</p>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export function PaymentTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const payment = config.payment;
  const [section, setSection] = useState<"generated" | "approved">("generated");
  const setGenerated = (patch: Partial<PaymentGeneratedTemplate>) =>
    onChange({ ...config, payment: { ...payment, generated: { ...payment.generated, ...patch } } });
  const setApproved = (patch: Partial<PaymentApprovedTemplate>) =>
    onChange({ ...config, payment: { ...payment, approved: { ...payment.approved, ...patch } } });

  const g = payment.generated;
  const a = payment.approved;
  const previewText =
    section === "generated" ? g.textBeforeQrCode || g.textBeforePixCode : a.message;
  const previewButtons =
    section === "generated"
      ? [
          ...(g.verifyStatusButtonEnabled ? [{ label: g.verifyStatusButtonText }] : []),
          ...(g.copyCodeButtonEnabled ? [{ label: g.copyCodeButtonText }] : []),
        ]
      : a.accessButtonEnabled
        ? [{ label: a.accessButtonText }]
        : [];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex gap-1 rounded-xl border border-white/[0.08] p-1">
          <button
            type="button"
            onClick={() => setSection("generated")}
            className={
              section === "generated"
                ? "flex-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
                : "flex-1 rounded-lg px-3 py-2 text-sm text-white/50 hover:bg-white/[0.05]"
            }
          >
            PIX gerado
          </button>
          <button
            type="button"
            onClick={() => setSection("approved")}
            className={
              section === "approved"
                ? "flex-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
                : "flex-1 rounded-lg px-3 py-2 text-sm text-white/50 hover:bg-white/[0.05]"
            }
          >
            Pagamento aprovado
          </button>
        </div>

        {section === "generated" && (
          <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
            <Field label="Layout" htmlFor="">
              <select
                className={selectCls}
                value={g.layout}
                onChange={(e) =>
                  setGenerated({ layout: e.target.value as PaymentGeneratedTemplate["layout"] })
                }
              >
                {LAYOUTS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            <ToggleRow
              label="Mostrar QR Code"
              checked={g.showQrCode}
              onCheckedChange={(showQrCode) => setGenerated({ showQrCode })}
            />
            <ToggleRow
              label="Código PIX na mesma mensagem"
              checked={g.pixCodeSameMessage}
              onCheckedChange={(pixCodeSameMessage) => setGenerated({ pixCodeSameMessage })}
            />
            <Field label="Texto antes do QR Code" htmlFor="">
              <RichTextEditor
                value={g.textBeforeQrCode}
                onChange={(textBeforeQrCode) => setGenerated({ textBeforeQrCode })}
              />
            </Field>
            <Field label="Texto antes do código PIX" htmlFor="">
              <RichTextEditor
                value={g.textBeforePixCode}
                onChange={(textBeforePixCode) => setGenerated({ textBeforePixCode })}
              />
            </Field>
            <ToggleRow
              label="Botão verificar status"
              checked={g.verifyStatusButtonEnabled}
              onCheckedChange={(verifyStatusButtonEnabled) =>
                setGenerated({ verifyStatusButtonEnabled })
              }
            />
            {g.verifyStatusButtonEnabled && (
              <Field label="Texto do botão verificar status" htmlFor="">
                <Input
                  value={g.verifyStatusButtonText}
                  onChange={(e) => setGenerated({ verifyStatusButtonText: e.target.value })}
                />
              </Field>
            )}
            <ToggleRow
              label="Botão copiar código"
              checked={g.copyCodeButtonEnabled}
              onCheckedChange={(copyCodeButtonEnabled) => setGenerated({ copyCodeButtonEnabled })}
            />
            {g.copyCodeButtonEnabled && (
              <Field label="Texto do botão copiar código" htmlFor="">
                <Input
                  value={g.copyCodeButtonText}
                  onChange={(e) => setGenerated({ copyCodeButtonText: e.target.value })}
                />
              </Field>
            )}
            <Field label="Mídia" htmlFor="">
              <MediaUploader value={g.media} onChange={(media) => setGenerated({ media })} />
            </Field>
          </div>
        )}

        {section === "approved" && (
          <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
            <Field label="Mensagem" htmlFor="">
              <RichTextEditor value={a.message} onChange={(message) => setApproved({ message })} />
            </Field>
            <Field label="Mídia" htmlFor="">
              <MediaUploader value={a.media} onChange={(media) => setApproved({ media })} />
            </Field>
            <ToggleRow
              label="Botão de acesso"
              checked={a.accessButtonEnabled}
              onCheckedChange={(accessButtonEnabled) => setApproved({ accessButtonEnabled })}
            />
            {a.accessButtonEnabled && (
              <Field label="Texto do botão de acesso" htmlFor="">
                <Input
                  value={a.accessButtonText}
                  onChange={(e) => setApproved({ accessButtonText: e.target.value })}
                />
              </Field>
            )}
          </div>
        )}
      </div>
      <div className="lg:sticky lg:top-16 h-fit">
        <TelegramPreview text={previewText} buttons={previewButtons} />
      </div>
    </div>
  );
}
