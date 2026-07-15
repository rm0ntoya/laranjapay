import type { AsaasCardClient } from './card';

/** Mock dev/teste: número terminado em "0002" simula recusa (padrão de cartões de teste). */
export function createMockAsaasCard(): AsaasCardClient {
  return {
    async charge(input) {
      if (input.creditCard.number.endsWith('0002')) {
        return { ok: false, refusedReason: 'Transação recusada pela adquirente (mock)' };
      }
      return {
        ok: true,
        paymentId: `pay_mockcard_${Math.random().toString(36).slice(2, 10)}`,
        status: 'CONFIRMED',
        brand: 'VISA',
        last4: input.creditCard.number.slice(-4),
        netValueReais: null,
      };
    },
  };
}
