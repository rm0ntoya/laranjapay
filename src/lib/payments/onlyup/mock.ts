import type { PixProvider } from '../types';

/**
 * Mock determinístico do provedor OnlyUp. Sem rede.
 * Usado em dev/testes quando ONLYUP_CLIENT_ID não está definido.
 */
export function createMockOnlyUp(): PixProvider {
  let seq = 0;
  return {
    providerName: 'onlyup',
    async cashIn(input) {
      seq += 1;
      return {
        providerRef: `in:mock-txid-${seq}`,
        copyPaste: `00020126...${input.externalId}`,
        gatewayFeeCents: null,
      };
    },
    async cashOut(input) {
      seq += 1;
      return { providerRef: `out:${input.externalId}`, status: 'pending' };
    },
    async getBalance() {
      return { availableCents: 1_000_000 };
    },
    async decode() {
      throw new Error('onlyup mock: decode não suportado');
    },
    async getTransaction(providerRef) {
      return {
        providerRef,
        type: 'PIX_IN',
        status: 'pending',
        amountCents: 10_000,
        gatewayFeeCents: null,
        netAmountCents: null,
        endToEndId: null,
        paidAt: null,
        counterparty: null,
      };
    },
  };
}
