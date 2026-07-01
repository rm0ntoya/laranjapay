import type { PixProvider, TreasuryProvider } from '../types';

/**
 * Mock determinístico do provedor GGPix. Sem rede. Usado em dev/testes quando
 * GGPIXAPI_API_KEY não está definido. Valores fake porém coerentes (centavos inteiros).
 */
export function createMockGgpix(): PixProvider & TreasuryProvider {
  let seq = 0;
  return {
    providerName: 'ggpix',
    async cashIn(input) {
      seq += 1;
      return {
        providerRef: `mock-in-${seq}`,
        copyPaste: `00020126...${input.externalId}`,
        gatewayFeeCents: 99,
      };
    },
    async cashOut(input) {
      seq += 1;
      return { providerRef: `mock-out-${seq}`, status: 'pending' };
    },
    async getBalance() {
      return { availableCents: 1_000_000 };
    },
    async decode() {
      return {
        beneficiaryName: 'Mock Beneficiário',
        city: 'SAO PAULO',
        amountCents: null,
        pixKey: 'mock@pix.com',
        institution: 'Mock Bank',
      };
    },
    async getTransaction(providerRef) {
      return {
        providerRef,
        type: 'PIX_IN',
        status: 'pending',
        amountCents: 10_000,
        gatewayFeeCents: 99,
        netAmountCents: 9_901,
        endToEndId: null,
        paidAt: null,
        counterparty: { name: 'Mock Pagador', document: '12345678900', bankName: 'Mock Bank' },
      };
    },

    async cryptoConfig() {
      return { enabled: true, minAmountBRLCents: 10_000, maxAmountBRLCents: 5_000_000 };
    },
    async cryptoQuote(amountBRLCents) {
      // taxa fake ~5.40 BRL/USDT
      return { estimatedUSDT: Math.round((amountBRLCents / 100 / 5.4) * 100) / 100, hasLiquidity: true };
    },
    async cryptoWallets() {
      return [{ id: 'mock-wallet-1', address: '0x52908400098527886E0F7030069857D2E4169EE7', label: 'Tesouraria BSC' }];
    },
    async cryptoWithdraw(input) {
      seq += 1;
      return {
        providerRef: `mock-cw-${seq}`,
        status: 'pending',
        estimatedUSDT: Math.round((input.amountBRLCents / 100 / 5.4) * 100) / 100,
      };
    },
    async cryptoWithdrawStatus(providerRef) {
      return { status: 'pending', actualUSDT: null, txHash: null };
    },
  };
}
