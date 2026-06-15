export interface CreateQrCodeInput {
  amountCents: number; externalId: string; description?: string;
  payer: { name: string; document: string };
}
export interface CreateQrCodeResult { bspayRef: string; qrCode: string; copyPaste: string; }

export interface MakePaymentInput {
  amountCents: number; externalId: string;
  creditParty: { pixKey: string; pixKeyType: string; name: string };
}
export interface MakePaymentResult { bspayRef: string; status: 'accepted' | 'pending' | 'rejected'; }

/** Contrato que o adapter real implementa contra https://dev.bspay.co (API v2). */
export interface BspayClient {
  createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult>;
  makePayment(input: MakePaymentInput): Promise<MakePaymentResult>;
}
