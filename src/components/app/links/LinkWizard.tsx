import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { criarLinkFn } from "@/lib/api/payment-link.functions";
import { INITIAL_WIZARD_STATE, reaisToCents, type WizardState } from "./wizard/types";
import { StepNome } from "./wizard/StepNome";
import { StepModelo } from "./wizard/StepModelo";
import { StepPrecificacao } from "./wizard/StepPrecificacao";
import { StepPlanos } from "./wizard/StepPlanos";
import { StepEntrega } from "./wizard/StepEntrega";
import { StepRegras } from "./wizard/StepRegras";
import { StepRevisao } from "./wizard/StepRevisao";

const STEPS = ["Nome", "Modelo", "Precificação", "Planos", "Entrega", "Regras", "Revisão"] as const;

export default function LinkWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [state, setState] = useState<WizardState>(INITIAL_WIZARD_STATE);

  const patch = (p: Partial<WizardState>) => setState((s) => ({ ...s, ...p }));

  const criar = useMutation({
    mutationFn: () => criarLinkFn({
      data: {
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
      toast.success("Link criado!");
      navigate({ to: "/app/links" });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Não foi possível criar o link"),
  });

  const canAdvance = (() => {
    switch (step) {
      case 0: return state.title.trim().length > 0;
      case 1: return state.checkoutTemplate !== null;
      case 2: return state.chargeType !== null;
      case 3: return state.planos.every((p) =>
        p.priceMode === "fixed" ? reaisToCents(p.amountReais) !== null : (reaisToCents(p.minReais) !== null && reaisToCents(p.maxReais) !== null),
      ) && (state.checkoutTemplate !== "creator" || state.planos.length >= 2);
      default: return true;
    }
  })();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Novo link de pagamento</h2>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-black/30 p-1.5">
        {STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-1">
            <button
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              className={`flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 font-mono text-[11px] uppercase tracking-wide transition-colors ${
                i === step ? "bg-gradient-brand text-white" : i < step ? "text-emerald-400" : "text-white/25"
              }`}
            >
              {i < step && <Check className="h-3 w-3" />} {label}
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        {step === 0 && <StepNome state={state} patch={patch} />}
        {step === 1 && <StepModelo state={state} patch={patch} />}
        {step === 2 && <StepPrecificacao state={state} patch={patch} />}
        {step === 3 && <StepPlanos state={state} patch={patch} />}
        {step === 4 && <StepEntrega state={state} patch={patch} />}
        {step === 5 && <StepRegras state={state} patch={patch} />}
        {step === 6 && <StepRevisao state={state} />}
      </div>

      <div className="flex items-center justify-between">
        <button
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="rounded-xl border border-white/[0.08] px-5 py-2.5 text-sm font-medium text-white/70 transition-colors hover:border-white/20 disabled:pointer-events-none disabled:opacity-30"
        >
          Voltar
        </button>
        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep((s) => s + 1)}
            disabled={!canAdvance}
            className="rounded-xl bg-gradient-brand px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Continuar
          </button>
        ) : (
          <button
            onClick={() => criar.mutate()}
            disabled={criar.isPending}
            className="rounded-xl bg-gradient-brand px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {criar.isPending ? "Criando…" : "Criar link"}
          </button>
        )}
      </div>
    </div>
  );
}
