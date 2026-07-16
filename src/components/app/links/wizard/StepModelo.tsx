import { Zap, Building2, Layers, Palette } from "lucide-react";
import type { WizardState, CheckoutTemplateId } from "./types";

const TEMPLATES: { id: CheckoutTemplateId; title: string; subtitle: string; Icon: typeof Zap }[] = [
  { id: "simples", title: "Direto", subtitle: "1 tela, fricção mínima — ideal pra preço único", Icon: Zap },
  { id: "formal", title: "Profissional", subtitle: "2 colunas, todos os campos, tom corporativo", Icon: Building2 },
  { id: "completo", title: "Multi-etapas", subtitle: "Carrinho → Dados → Pagamento → Confirmação", Icon: Layers },
  { id: "creator", title: "Vitrine", subtitle: "Grade de planos + prévias — exige 2+ planos", Icon: Palette },
];

export function StepModelo({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">Escolha o layout do seu checkout. Todos aceitam PIX; cartão e boleto podem ser ligados depois em Regras.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            onClick={() => patch({ checkoutTemplate: t.id, chargeType: t.id === "creator" ? "multi_plan" : state.chargeType })}
            className={`flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition-colors ${
              state.checkoutTemplate === t.id ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
            }`}
          >
            <t.Icon className={`h-7 w-7 ${state.checkoutTemplate === t.id ? "text-[#ff8a3d]" : "text-white/60"}`} />
            <p className={`text-[14px] font-semibold ${state.checkoutTemplate === t.id ? "text-white" : "text-white/80"}`}>{t.title}</p>
            <p className="text-[12.5px] text-white/45">{t.subtitle}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
