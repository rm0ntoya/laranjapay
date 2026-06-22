import type { BspayClient } from './types';

function mockAddress(network: string): string {
  if (network === 'tron') return 'TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr';
  if (network === 'bitcoin') return 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
  return '0x52908400098527886E0F7030069857D2E4169EE7';
}

export function createMockBspay(opts: { rejectPayment?: boolean; pendingPayment?: boolean } = {}): BspayClient {
  let seq = 0;
  return {
    async createQrCode(input) {
      seq += 1;
      return { bspayRef: `mock-qr-${seq}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment(input) {
      seq += 1;
      const status = opts.rejectPayment ? 'rejected' : opts.pendingPayment ? 'pending' : 'accepted';
      return { bspayRef: `mock-pay-${seq}`, status };
    },
    async getBalance() {
      return { availableCents: 1_000_000, blockedCents: 0, pendingCents: 0, totalCents: 1_000_000 };
    },
    async createCryptoDeposit(input) {
      seq += 1;
      return { bspayRef: `mock-dep-${seq}`, depositAddress: mockAddress(input.network), expiresAt: null };
    },
    async createStaticWallet(input) {
      return { depositAddress: mockAddress(input.network) };
    },
    async sendCrypto(input) {
      seq += 1;
      const status = opts.rejectPayment ? 'rejected' : opts.pendingPayment ? 'pending' : 'accepted';
      return { bspayRef: `mock-send-${seq}`, status };
    },
    async getConversionRate(input) {
      return { rate: '5.20', estimatedAmount: (Number(input.amount) * 5.2).toFixed(2) };
    },
    async simulateConversion(input) {
      return { fromAmount: input.amount, toAmount: (Number(input.amount) * 5.2).toFixed(2), rate: '5.20', spread: '0.01', fee: '0.50', expiresAt: new Date(Date.now() + 30_000).toISOString() };
    },
    async executeConversion(input) {
      return { conversionId: `mock-cv-${seq}`, amountTo: (Number(input.amount) * 5.2).toFixed(2), rate: '5.20', fee: '0.50' };
    },
    async getFees() {
      return { cashInPercentBps: 350, cashInFixedCents: 0, cashOutPercentBps: 350, cashOutFixedCents: 0 };
    },
  };
}
