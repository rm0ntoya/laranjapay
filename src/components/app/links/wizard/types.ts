import type { WalletId } from "@/lib/payments/types";

/** Carteiras que geram cobrança (link de pagamento cria uma cobrança por venda). A Efí é
 *  chave Pix temporária — não gera cobrança direta — então NÃO pode lastrear um link. */
export type ChargeWalletId = Exclude<WalletId, "efi">;

export type ChargeType = "single" | "multi_plan";
export type CheckoutTemplateId = "simples" | "formal" | "completo" | "creator";

export interface WizardPlano {
  name: string | null;
  priceMode: "fixed" | "open";
  amountReais: string;
  minReais: string;
  maxReais: string;
  deliveryType: "none" | "email_content";
  deliveryContent: string;
  deliveryEmailSubject: string;
  deliveryEmailBody: string;
}

export interface WizardState {
  title: string;
  description: string;
  checkoutTemplate: CheckoutTemplateId | null;
  chargeType: ChargeType | null;
  planCount: number; // só relevante se chargeType === 'multi_plan'
  planos: WizardPlano[];
  feeMode: "absorb" | "pass";
  wallet: ChargeWalletId;
  acceptsBoleto: boolean;
  acceptsCard: boolean;
  maxInstallments: number;
  maxInstallmentsNoInterest: number;
  bannerImageUrl: string | null;
  avatarImageUrl: string | null;
  previewImageUrls: string[];
  checkoutTheme: "dark" | "light";
  vitrineDisplayName: string;
  vitrineRatingLabel: string;
  vitrineContentLabel: string;
  primaryColor: string;
  accentColor: string;
  nameFieldMode: "off" | "optional" | "required";
  emailFieldMode: "off" | "optional" | "required";
  cpfFieldMode: "off" | "optional" | "required";
  expiresAt: string;
  maxUses: string;
}

export const EMPTY_PLANO: WizardPlano = {
  name: null, priceMode: "fixed", amountReais: "", minReais: "", maxReais: "",
  deliveryType: "none", deliveryContent: "", deliveryEmailSubject: "", deliveryEmailBody: "",
};

export const INITIAL_WIZARD_STATE: WizardState = {
  title: "", description: "", checkoutTemplate: null, chargeType: null, planCount: 1,
  planos: [{ ...EMPTY_PLANO }],
  feeMode: "absorb", wallet: "onlyup", acceptsBoleto: false, acceptsCard: false,
  maxInstallments: 1, maxInstallmentsNoInterest: 1,
  bannerImageUrl: null, avatarImageUrl: null, previewImageUrls: [],
  checkoutTheme: "dark", vitrineDisplayName: "", vitrineRatingLabel: "", vitrineContentLabel: "",
  primaryColor: "#ff6a00", accentColor: "#ffb566",
  nameFieldMode: "required", emailFieldMode: "off", cpfFieldMode: "off",
  expiresAt: "", maxUses: "",
};

export const reaisToCents = (s: string): number | null => {
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};
