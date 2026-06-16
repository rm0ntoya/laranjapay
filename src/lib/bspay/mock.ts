import type { BspayClient } from './types';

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
  };
}
