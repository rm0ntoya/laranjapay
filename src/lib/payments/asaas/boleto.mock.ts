import type { AsaasBoletoClient } from './boleto';

export function createMockAsaasBoleto(): AsaasBoletoClient {
  return {
    async create(input) {
      const id = `pay_mock_${Math.random().toString(36).slice(2, 10)}`;
      return {
        paymentId: id,
        bankSlipUrl: `https://sandbox.asaas.com/b/pdf/${id}`,
        invoiceUrl: `https://sandbox.asaas.com/i/${id}`,
        status: 'PENDING',
      };
    },
    async getIdentificationField() {
      return { identificationField: '00190000090275928800021932978170187890000005000', barCode: '00191878900000050000000002759288002193297817', nossoNumero: '027592880' };
    },
    async cancel() { /* no-op */ },
  };
}
