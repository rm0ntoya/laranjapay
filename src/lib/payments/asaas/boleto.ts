import { createAsaasHttp, type AsaasHttpConfig } from './http';

export interface AsaasBoletoInput {
  asaasCustomerId: string;
  valueReais: number;
  dueDate: string;             // YYYY-MM-DD
  externalReference: string;   // SEMPRE "boleto:<id>"
  description?: string;
  discount?: { value: number; dueDateLimitDays: number; type: 'FIXED' | 'PERCENTAGE' };
  interest?: { value: number };
  fine?: { value: number; type: 'FIXED' | 'PERCENTAGE' };
}

export interface AsaasBoletoResult {
  paymentId: string;
  bankSlipUrl: string;
  invoiceUrl: string;
  status: string;
}

export interface AsaasPixQrCode {
  /** PNG em base64 (sem prefixo data:). */
  encodedImage: string;
  /** Copia-e-cola do Pix. */
  payload: string;
}

export interface AsaasBoletoClient {
  create(input: AsaasBoletoInput): Promise<AsaasBoletoResult>;
  getIdentificationField(paymentId: string): Promise<{ identificationField: string; barCode: string; nossoNumero: string }>;
  /** QR Pix da cobrança (bolepix) — GET /payments/{id}/pixQrCode. */
  getPixQrCode(paymentId: string): Promise<AsaasPixQrCode>;
  cancel(paymentId: string): Promise<void>;
}

export function createAsaasBoleto(cfg: AsaasHttpConfig): AsaasBoletoClient {
  const http = createAsaasHttp(cfg);
  return {
    async create(input) {
      const payment = await http.post('/payments', {
        customer: input.asaasCustomerId,
        billingType: 'BOLETO',
        value: input.valueReais,
        dueDate: input.dueDate,
        externalReference: input.externalReference,
        ...(input.description ? { description: input.description } : {}),
        ...(input.discount ? { discount: input.discount } : {}),
        ...(input.interest ? { interest: input.interest } : {}),
        ...(input.fine ? { fine: input.fine } : {}),
      });
      const paymentId = String(payment.id ?? '');
      if (!paymentId) throw new Error('asaas: POST /payments (boleto) sem id na resposta');
      return {
        paymentId,
        bankSlipUrl: String(payment.bankSlipUrl ?? ''),
        invoiceUrl: String(payment.invoiceUrl ?? ''),
        status: String(payment.status ?? 'PENDING'),
      };
    },
    async getIdentificationField(paymentId) {
      const json = await http.get(`/payments/${encodeURIComponent(paymentId)}/identificationField`);
      return {
        identificationField: String(json.identificationField ?? ''),
        barCode: String(json.barCode ?? ''),
        nossoNumero: String(json.nossoNumero ?? ''),
      };
    },
    async getPixQrCode(paymentId) {
      const json = await http.get(`/payments/${encodeURIComponent(paymentId)}/pixQrCode`);
      return {
        encodedImage: String(json.encodedImage ?? ''),
        payload: String(json.payload ?? ''),
      };
    },
    async cancel(paymentId) {
      try {
        await http.del(`/payments/${encodeURIComponent(paymentId)}`);
      } catch (err) {
        // 404 = já removido na Asaas; tolerar (caller marca canceled de qualquer jeito).
        if (err instanceof Error && /\(404\)/.test(err.message)) return;
        throw err;
      }
    },
  };
}
