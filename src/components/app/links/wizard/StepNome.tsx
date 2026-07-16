import type { WizardState } from "./types";

export function StepNome({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Título do link</span>
        <input
          value={state.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder="Ex.: Consultoria 1h"
          className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[15px] font-medium text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Descrição (opcional)</span>
        <textarea
          value={state.description}
          onChange={(e) => patch({ description: e.target.value })}
          rows={3}
          placeholder="O que o comprador está adquirindo"
          className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </label>
    </div>
  );
}
