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

export interface BalanceResult {
  availableCents: number;
  blockedCents: number;
  pendingCents: number;
  totalCents: number;
}

export interface CryptoDepositResult { bspayRef: string; depositAddress: string; expiresAt: string | null; }
export interface StaticWalletResult { depositAddress: string; }
export interface SendCryptoResult { bspayRef: string; status: 'accepted' | 'pending' | 'rejected'; }
export interface ConversionRateResult { rate: string; estimatedAmount: string; }
export interface ConversionSimulateResult { fromAmount: string; toAmount: string; rate: string; spread: string; fee: string; expiresAt: string; }
export interface ConversionExecuteResult { conversionId: string; amountTo: string; rate: string; fee: string; }

export interface BspayFeesResult {
  cashInPercentBps: number;
  cashInFixedCents: number;
  cashOutPercentBps: number;
  cashOutFixedCents: number;
}

/** Contrato que o adapter real implementa contra https://dev.bspay.co (API v2). */
export interface BspayClient {
  createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult>;
  makePayment(input: MakePaymentInput): Promise<MakePaymentResult>;
  getBalance(): Promise<BalanceResult>;
  createCryptoDeposit(input: { asset: string; network: string; externalId: string; amount?: string }): Promise<CryptoDepositResult>;
  createStaticWallet(input: { asset: string; network: string }): Promise<StaticWalletResult>;
  sendCrypto(input: { asset: string; network: string; address: string; amount: string; externalId: string }): Promise<SendCryptoResult>;
  getConversionRate(input: { base: string; dest: string; amount: string }): Promise<ConversionRateResult>;
  simulateConversion(input: { base: string; dest: string; amount: string }): Promise<ConversionSimulateResult>;
  executeConversion(input: { base: string; dest: string; amount: string; externalId: string }): Promise<ConversionExecuteResult>;
  getFees(): Promise<BspayFeesResult>;
}
