export interface CreateQrCodeInput { amountCents: number; externalId: string; description?: string; }
export interface CreateQrCodeResult { bspayRef: string; qrCode: string; copyPaste: string; }

export interface MakePaymentInput {
  amountCents: number; externalId: string;
  creditParty: { pixKey: string; pixKeyType: string; name: string };
}
export interface MakePaymentResult { bspayRef: string; status: 'accepted' | 'rejected'; }

/** Contrato que o adapter real (Plano 3/4) implementa contra https://bspay.readme.io/. */
export interface BspayClient {
  createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult>;
  makePayment(input: MakePaymentInput): Promise<MakePaymentResult>;
}
