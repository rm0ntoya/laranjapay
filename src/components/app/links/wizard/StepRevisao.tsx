import type { WizardState } from "./types";

export function StepRevisao({ state }: { state: WizardState }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-lg font-semibold text-white">{state.title || "—"}</p>
        {state.description && <p className="mt-1 text-sm text-white/50">{state.description}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Modelo</p>
          <p className="mt-1 text-white">{state.checkoutTemplate}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Planos</p>
          <p className="mt-1 text-white">{state.planos.length}</p>
        </div>
      </div>
      <div className="space-y-2">
        {state.planos.map((p, i) => (
          <div key={i} className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm">
            <span className="text-white/80">{p.name || `Plano ${i + 1}`}</span>
            <span className="font-mono text-white">
              {p.priceMode === "fixed" ? `R$ ${p.amountReais || "0,00"}` : `R$ ${p.minReais || "0"}–${p.maxReais || "0"}`}
              {p.deliveryType === "email_content" ? " · com entrega" : " · sem entrega"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
