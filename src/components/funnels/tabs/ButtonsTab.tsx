import { nanoid } from "nanoid";
import type {
  FunnelConfig,
  CustomButtonConfig,
  CustomButtonAction,
} from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

const ACTIONS: { value: CustomButtonAction; label: string }[] = [
  { value: "show_plans", label: "Mostrar planos" },
  { value: "show_packs", label: "Mostrar packs" },
  { value: "show_ranking", label: "Mostrar ranking" },
  { value: "support", label: "Suporte" },
  { value: "external_url", label: "URL externa" },
  { value: "renew_subscription", label: "Renovar assinatura" },
  { value: "check_payment_status", label: "Verificar status do pagamento" },
];
const selectCls = "h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm";

function newButton(): CustomButtonConfig {
  return { id: nanoid(8), enabled: true, text: "", action: "show_plans", url: null };
}

export function ButtonsTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const buttons = config.buttons;
  const setButtons = (next: CustomButtonConfig[]) => onChange({ ...config, buttons: next });
  const setItem = (i: number, patch: Partial<CustomButtonConfig>) =>
    setButtons(buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  return (
    <div className="space-y-4">
      {buttons.map((b, i) => (
        <div key={b.id} className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <p className="font-medium">Botão {i + 1}</p>
            <div className="flex items-center gap-3">
              <Switch checked={b.enabled} onCheckedChange={(enabled) => setItem(i, { enabled })} />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setButtons(buttons.filter((_, j) => j !== i))}
              >
                Remover
              </Button>
            </div>
          </div>
          <Field label="Texto" htmlFor="">
            <Input value={b.text} onChange={(e) => setItem(i, { text: e.target.value })} />
          </Field>
          <Field label="Ação" htmlFor="">
            <select
              className={selectCls}
              value={b.action}
              onChange={(e) => {
                const action = e.target.value as CustomButtonAction;
                setItem(i, { action, url: action === "external_url" ? (b.url ?? "") : null });
              }}
            >
              {ACTIONS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>
          {b.action === "external_url" && (
            <Field label="URL" htmlFor="">
              <Input
                placeholder="https://..."
                value={b.url ?? ""}
                onChange={(e) => setItem(i, { url: e.target.value })}
              />
            </Field>
          )}
        </div>
      ))}
      <Button variant="outline" onClick={() => setButtons([...buttons, newButton()])}>
        + Botão
      </Button>
    </div>
  );
}
