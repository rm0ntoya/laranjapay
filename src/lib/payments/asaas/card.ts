import { createAsaasHttp, type AsaasHttpConfig } from './http';

export interface AsaasCardChargeInput {
  asaasCustomerId: string;
  valueReais: number;
  externalReference: string; // SEMPRE "card:<id>"
  description?: string;
  installmentCount: number;  // 1 = à vista
  remoteIp: string;          // IP do comprador — antifraude Asaas
  creditCard: {
    holderName: string;
    number: string;   // NUNCA logar/persistir
    expiryMonth: string;
    expiryYear: string;
    ccv: string;      // NUNCA logar/persistir
  };
  holderInfo: {
    name: string;
    email: string;
    cpfCnpj: string;
    postalCode: string;
    addressNumber: string;
    phone: string;
  };
}

export type AsaasCardChargeResult =
  | { ok: true; paymentId: string; status: string; brand: string | null; last4: string | null; netValueReais: number | null }
  | { ok: false; refusedReason: string };

export interface AsaasCardClient {
  charge(input: AsaasCardChargeInput): Promise<AsaasCardChargeResult>;
}

/** Cobrança transparente de cartão — POST /payments com billingType CREDIT_CARD.
 *  Recusa da adquirente vem como 400 com descrição; vira { ok:false } em vez de throw
 *  (recusa é fluxo normal do checkout, não erro de sistema). */
export function createAsaasCard(cfg: AsaasHttpConfig): AsaasCardClient {
  const http = createAsaasHttp(cfg);
  return {
    async charge(input) {
      const today = new Date().toLocaleString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
      let json: Record<string, unknown>;
      try {
        json = await http.post('/payments', {
          customer: input.asaasCustomerId,
          billingType: 'CREDIT_CARD',
          dueDate: today,
          description: input.description,
          externalReference: input.externalReference,
          remoteIp: input.remoteIp,
          ...(input.installmentCount > 1
            ? { installmentCount: input.installmentCount, totalValue: input.valueReais }
            : { value: input.valueReais }),
          creditCard: input.creditCard,
          creditCardHolderInfo: {
            ...input.holderInfo,
            addressComplement: null,
          },
        });
      } catch (err) {
        // http.ts loga método/path/status e corpo truncado do ERRO (nunca o request).
        const msg = err instanceof Error ? err.message : String(err);
        // 4xx da Asaas em cartão = recusa/validação (ex.: "cartão recusado", "invalid_creditCard")
        if (/\(4\d\d\)/.test(msg)) {
          return { ok: false, refusedReason: msg.replace(/^asaas: POST \/payments falhou \(\d+\): /, '').slice(0, 300) };
        }
        throw err;
      }
      const cc = (json.creditCard ?? {}) as Record<string, unknown>;
      return {
        ok: true,
        paymentId: String(json.id ?? ''),
        status: String(json.status ?? 'PENDING'),
        brand: cc.creditCardBrand != null ? String(cc.creditCardBrand) : null,
        last4: cc.creditCardNumber != null ? String(cc.creditCardNumber) : null,
        netValueReais: typeof json.netValue === 'number' ? json.netValue : null,
      };
    },
  };
}
