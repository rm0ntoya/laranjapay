import type { BspayClient } from './types';

export function createMockBspay(opts: { rejectPayment?: boolean } = {}): BspayClient {
  let seq = 0;
  return {
    async createQrCode(input) {
      seq += 1;
      return { bspayRef: `mock-qr-${seq}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment(input) {
      seq += 1;
      return { bspayRef: `mock-pay-${seq}`, status: opts.rejectPayment ? 'rejected' : 'accepted' };
    },
  };
}
