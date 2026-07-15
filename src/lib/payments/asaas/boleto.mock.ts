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
    async getPixQrCode() {
      // 1×1 PNG transparente — suficiente pra <img> não quebrar em dev/teste.
      return {
        encodedImage: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        payload: '00020101021226730014br.gov.bcb.pix2551pix-h.asaas.com/pixqrcode/cobv/pay_mock5204000053039865802BR5905ASAAS6009Joinville61088922827162070503***63045E7A',
      };
    },
    async cancel() { /* no-op */ },
  };
}
