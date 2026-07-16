import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Lightbulb } from "lucide-react";
import { atualizarLinkFn } from "@/lib/api/payment-link.functions";
import { CuponsTab } from "./links/CuponsTab";
import { StepModelo } from "./links/wizard/StepModelo";
import { StepPrecificacao } from "./links/wizard/StepPrecificacao";
import { StepPlanos } from "./links/wizard/StepPlanos";
import { StepEntrega } from "./links/wizard/StepEntrega";
import { StepRegras } from "./links/wizard/StepRegras";
import { reaisToCents, type WizardState } from "./links/wizard/types";

type Tab = "modelo" | "precificacao" | "planos" | "entrega" | "regras" | "cupons" | "previa";

/** Editor pós-criação de um link de pagamento já existente (`link_plans`, Task
 *  4-7). A criação em si é feita pelo wizard sequencial (`LinkWizard.tsx`, Task 8);
 *  aqui os mesmos componentes `Step*` são reaproveitados como abas independentes —
 *  o usuário pode saltar direto pra qualquer seção sem repetir o fluxo de criação. */
export function LinkEditor({
  linkId,
  slug,
  initial,
}: {
  linkId: string;
  /** Slug real do link — sempre presente (link já existe); habilita a prévia ao vivo. */
  slug: string;
  initial: WizardState;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("planos");
  const [state, setState] = useState<WizardState>(initial);
  const patch = (p: Partial<WizardState>) => setState((s) => ({ ...s, ...p }));

  const salvar = useMutation({
    mutationFn: () =>
      atualizarLinkFn({
        data: {
          id: linkId,
          title: state.title,
          description: state.description || undefined,
          checkoutTemplate: state.checkoutTemplate ?? "simples",
          planos: state.planos.map((p) => ({
            name: p.name,
            priceMode: p.priceMode,
            amountCents: p.priceMode === "fixed" ? reaisToCents(p.amountReais) : null,
            minAmountCents: p.priceMode === "open" ? reaisToCents(p.minReais) : null,
            maxAmountCents: p.priceMode === "open" ? reaisToCents(p.maxReais) : null,
            deliveryType: p.deliveryType,
            deliveryContent: p.deliveryContent || null,
            deliveryEmailSubject: p.deliveryEmailSubject || null,
            deliveryEmailBody: p.deliveryEmailBody || null,
          })),
          feeMode: state.feeMode,
          wallet: state.wallet,
          acceptsBoleto: state.acceptsBoleto,
          acceptsCard: state.acceptsCard,
          maxInstallments: state.maxInstallments,
          maxInstallmentsNoInterest: state.maxInstallmentsNoInterest,
          bannerImageUrl: state.bannerImageUrl,
          avatarImageUrl: state.avatarImageUrl,
          previewImageUrls: state.previewImageUrls,
          checkoutTheme: state.checkoutTheme,
          vitrineDisplayName: state.vitrineDisplayName || null,
          vitrineRatingLabel: state.vitrineRatingLabel || null,
          vitrineContentLabel: state.vitrineContentLabel || null,
          primaryColor: state.primaryColor,
          accentColor: state.accentColor,
          nameFieldMode: state.nameFieldMode,
          emailFieldMode: state.emailFieldMode,
          cpfFieldMode: state.cpfFieldMode,
          expiresAt: state.expiresAt ? new Date(`${state.expiresAt}T23:59:59`).toISOString() : null,
          maxUses: state.maxUses ? parseInt(state.maxUses, 10) : null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-link", linkId] });
      qc.invalidateQueries({ queryKey: ["payment-links"] });
      toast.success("Link atualizado!");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Não foi possível salvar"),
  });

  const tabBtn = (id: Tab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={
        tab === id
          ? "rounded-lg bg-[#ff6a00] px-3.5 py-2 text-[13px] font-medium text-white transition-colors"
          : "rounded-lg px-3.5 py-2 text-[13px] font-medium text-white/55 transition-colors hover:text-white"
      }
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <input
          value={state.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder="Título do link"
          className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[15px] font-medium text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
        <textarea
          value={state.description}
          onChange={(e) => patch({ description: e.target.value })}
          placeholder="Descrição (opcional)"
          rows={2}
          className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
        {tabBtn("modelo", "Modelo")}
        {tabBtn("precificacao", "Precificação")}
        {tabBtn("planos", "Planos")}
        {tabBtn("entrega", "Entrega")}
        {tabBtn("regras", "Regras")}
        {tabBtn("cupons", "Cupons")}
        {tabBtn("previa", "Prévia")}
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        {tab === "modelo" && <StepModelo state={state} patch={patch} />}
        {tab === "precificacao" && <StepPrecificacao state={state} patch={patch} />}
        {tab === "planos" && <StepPlanos state={state} patch={patch} />}
        {tab === "entrega" && <StepEntrega state={state} patch={patch} />}
        {tab === "regras" && <StepRegras state={state} patch={patch} />}
        {tab === "cupons" && <CuponsTab linkId={linkId} />}
        {tab === "previa" && (
          <div className="space-y-3">
            <p className="text-sm text-white/50">Prévia em tempo real do seu checkout</p>
            <div className="overflow-hidden rounded-2xl border border-white/[0.08]" style={{ height: 600 }}>
              <iframe
                src={`/pay/${slug}`}
                className="w-full h-full"
                title="Prévia do checkout"
                style={{ transform: "scale(0.85)", transformOrigin: "top center", width: "118%", height: "118%", marginLeft: "-9%" }}
              />
            </div>
            <p className="flex items-center justify-center gap-1 text-xs text-white/45 text-center">
              <Lightbulb className="h-3.5 w-3.5" /> Salve o link para ver as mudanças refletidas na prévia
            </p>
          </div>
        )}
      </div>

      <button
        onClick={() => salvar.mutate()}
        disabled={salvar.isPending}
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar alterações
      </button>
    </div>
  );
}
