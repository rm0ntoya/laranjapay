import type { WizardState, WizardPlano } from "./types";

const textCls = "w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";

export function StepEntrega({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const setPlano = (i: number, p: Partial<WizardPlano>) => {
    const next = [...state.planos];
    next[i] = { ...next[i], ...p };
    patch({ planos: next });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">Depois do pagamento, esse plano entrega algo automaticamente (acesso, arquivo, link) ou é só recebimento?</p>
      {state.planos.map((plano, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          {state.chargeType === "multi_plan" && <p className="text-sm font-semibold text-white">{plano.name || `Plano ${i + 1}`}</p>}
          <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#ff6a00]"
              checked={plano.deliveryType === "email_content"}
              onChange={(e) => setPlano(i, { deliveryType: e.target.checked ? "email_content" : "none" })}
            />
            <span><b>Fazer entrega após pagamento.</b> Enviamos um email automático com o conteúdo abaixo.</span>
          </label>
          {plano.deliveryType === "email_content" && (
            <textarea
              value={plano.deliveryContent}
              onChange={(e) => setPlano(i, { deliveryContent: e.target.value })}
              rows={4}
              placeholder="Ex.: Acesse seu curso em https://... com login: {{email}}"
              className={textCls}
            />
          )}
        </div>
      ))}
    </div>
  );
}
