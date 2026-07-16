import type { WizardState, WizardPlano } from "./types";

const inputCls = "w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";

export function StepPlanos({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const setPlano = (i: number, p: Partial<WizardPlano>) => {
    const next = [...state.planos];
    next[i] = { ...next[i], ...p };
    patch({ planos: next });
  };

  return (
    <div className="space-y-4">
      {state.planos.map((plano, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          {state.chargeType === "multi_plan" && (
            <label className="block">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome do plano {i + 1}</span>
              <input value={plano.name ?? ""} onChange={(e) => setPlano(i, { name: e.target.value })} placeholder="Ex.: Premium" className={inputCls} />
            </label>
          )}
          {state.chargeType === "single" && (
            <div className="flex gap-2">
              {(["fixed", "open"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPlano(i, { priceMode: m })}
                  className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${plano.priceMode === m ? "bg-[#ff6a00] text-white" : "text-white/55 hover:text-white"}`}
                >
                  {m === "fixed" ? "Valor fixo" : "Cliente escolhe"}
                </button>
              ))}
            </div>
          )}
          {plano.priceMode === "fixed" ? (
            <label className="block max-w-xs">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Preço (R$)</span>
              <input value={plano.amountReais} onChange={(e) => setPlano(i, { amountReais: e.target.value })} inputMode="decimal" placeholder="0,00" className={inputCls} />
            </label>
          ) : (
            <div className="grid max-w-md grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Mínimo (R$)</span>
                <input value={plano.minReais} onChange={(e) => setPlano(i, { minReais: e.target.value })} inputMode="decimal" placeholder="0,00" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Máximo (R$)</span>
                <input value={plano.maxReais} onChange={(e) => setPlano(i, { maxReais: e.target.value })} inputMode="decimal" placeholder="0,00" className={inputCls} />
              </label>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
