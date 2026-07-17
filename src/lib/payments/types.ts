/**
 * Porta (interface) do provedor de pagamentos PIX + tesouraria cripto.
 *
 * Toda quantia é em centavos inteiros (sem float). O adapter concreto (GGPix real
 * ou mock) implementa essas interfaces; os serviços dependem só da porta.
 */

export type PixKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP' | 'COPIAECOLA';
export type TxStatus = 'pending' | 'paid' | 'failed' | 'canceled';

export type WalletId = 'onlyup' | 'ggpix' | 'asaas' | 'efi';

/** Deriva WalletId a partir do valor livre gravado em transacoes/cobrancas.provider (text).
 *  Único lugar que decide o mapeamento — nenhum outro ponto do código deve reimplementar
 *  este ternário (bug de roteamento de saldo já corrigido 2x nesta feature: ledger.ts e
 *  cobranca.ts — este helper existe pra matar a classe de bug, não só a instância). */
export function walletFromProvider(provider: string): WalletId {
  if (provider === 'ggpix') return 'ggpix';
  if (provider === 'asaas') return 'asaas';
  if (provider === 'efi') return 'efi';
  return 'onlyup';
}

export interface CashInInput {
  amountCents: number;
  externalId: string;
  description: string;
  payer: { name: string; document: string; email?: string; phone?: string };
  /** Só carteira Asaas: id do customer (cus_...) já resolvido pelo serviço.
   *  OnlyUp/GGPix ignoram. Adapter Asaas exige (lança se ausente). */
  asaasCustomerId?: string;
}
export interface CashInResult {
  providerRef: string;
  copyPaste: string;
  gatewayFeeCents: number | null;
}

export interface CashOutInput {
  amountCents: number;
  externalId: string;
  pixKey: string;
  pixKeyType: PixKeyType;
  recipientName?: string;
  recipientDocument?: string;
  description?: string;
}
export interface CashOutResult {
  providerRef: string;
  status: TxStatus;
  failureReason?: string;
}

export interface BalanceResult {
  availableCents: number;
}

export interface DecodeResult {
  beneficiaryName: string;
  city: string | null;
  amountCents: number | null;
  pixKey: string | null;
  institution: string | null;
}

export interface ProviderTx {
  providerRef: string;
  type: 'PIX_IN' | 'PIX_OUT';
  status: TxStatus;
  amountCents: number;
  gatewayFeeCents: number | null;
  netAmountCents: number | null;
  endToEndId: string | null;
  paidAt: string | null;
  counterparty: { name: string | null; document: string | null; bankName: string | null } | null;
}

export interface PixProvider {
  providerName: WalletId;
  cashIn(i: CashInInput): Promise<CashInResult>;
  cashOut(i: CashOutInput): Promise<CashOutResult>;
  getBalance(): Promise<BalanceResult>;
  decode(copyPaste: string): Promise<DecodeResult>;
  getTransaction(providerRef: string): Promise<ProviderTx>;
}

export interface CryptoConfigResult {
  enabled: boolean;
  minAmountBRLCents: number;
  maxAmountBRLCents: number;
}
export interface CryptoQuoteResult {
  estimatedUSDT: number;
  hasLiquidity: boolean;
}
export interface CryptoWallet {
  id: string;
  address: string;
  label: string | null;
}
export interface CryptoWithdrawInput {
  amountBRLCents: number;
  externalId: string;
  walletId?: string;
  walletAddress?: string;
}
export interface CryptoWithdrawResult {
  providerRef: string;
  status: TxStatus;
  estimatedUSDT: number;
}
export interface CryptoWithdrawStatusResult {
  status: TxStatus;
  actualUSDT: number | null;
  txHash: string | null;
  failureReason?: string;
}

export interface TreasuryProvider {
  cryptoConfig(): Promise<CryptoConfigResult>;
  cryptoQuote(amountBRLCents: number): Promise<CryptoQuoteResult>;
  cryptoWallets(): Promise<CryptoWallet[]>;
  cryptoWithdraw(i: CryptoWithdrawInput): Promise<CryptoWithdrawResult>;
  cryptoWithdrawStatus(providerRef: string): Promise<CryptoWithdrawStatusResult>;
}
