import { EMPTY_PLANO, type WizardState, type ChargeType } from "./types";

export function StepPrecificacao({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const isCreator = state.checkoutTemplate === "creator";

  const choose = (chargeType: ChargeType) => {
    if (chargeType === "single") {
      patch({ chargeType, planCount: 1, planos: [{ ...EMPTY_PLANO }] });
    } else {
      const count = Math.max(2, state.planCount);
      patch({ chargeType, planCount: count, planos: Array.from({ length: count }, () => ({ ...EMPTY_PLANO })) });
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/60">Este link cobra um preço único ou tem vários planos pro comprador escolher?</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          onClick={() => choose("single")}
          disabled={isCreator}
          className={`rounded-2xl border p-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
            state.chargeType === "single" ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
          }`}
        >
          <p className="text-[14px] font-semibold text-white">Preço único</p>
          <p className="mt-1 text-[12.5px] text-white/45">Um valor fixo, ou o comprador escolhe dentro de uma faixa.</p>
        </button>
        <button
          onClick={() => choose("multi_plan")}
          className={`rounded-2xl border p-5 text-left transition-colors ${
            state.chargeType === "multi_plan" ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
          }`}
        >
          <p className="text-[14px] font-semibold text-white">Múltiplos planos</p>
          <p className="mt-1 text-[12.5px] text-white/45">2 a 5 opções nomeadas com preço fixo cada, o comprador escolhe uma.</p>
        </button>
      </div>
      {isCreator && (
        <p className="rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffb566]">
          O modelo Vitrine exige múltiplos planos — essa opção já foi selecionada automaticamente.
        </p>
      )}
      {state.chargeType === "multi_plan" && (
        <label className="block max-w-[200px]">
          <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Quantos planos?</span>
          <select
            value={state.planCount}
            onChange={(e) => {
              const count = Number(e.target.value);
              patch({ planCount: count, planos: Array.from({ length: count }, (_, i) => state.planos[i] ?? { ...EMPTY_PLANO }) });
            }}
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none focus:border-[#ff6a00]/50"
          >
            {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} planos</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
