import type {
  BalanceResult,
  CashInInput,
  CashInResult,
  CashOutInput,
  CashOutResult,
  DecodeResult,
  PixProvider,
  ProviderTx,
  TxStatus,
} from '../types';
import { createAsaasHttp, type AsaasHttpConfig } from './http';

export type RealAsaasConfig = AsaasHttpConfig;

/** Status Asaas (payments e transfers) → TxStatus da porta. */
function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'RECEIVED':
    case 'CONFIRMED':
    case 'RECEIVED_IN_CASH':
    case 'DONE':
      return 'paid';
    case 'FAILED':
      return 'failed';
    case 'CANCELLED':
    case 'REFUNDED':
      return 'canceled';
    default:
      return 'pending';
  }
}

function toCents(reais: unknown): number {
  return Math.round(Number(reais ?? 0) * 100);
}

function toReais(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

/** Data de hoje (UTC) em YYYY-MM-DD — dueDate mínimo aceito pela Asaas. */
function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createRealAsaas(cfg: RealAsaasConfig): PixProvider {
  const http = createAsaasHttp(cfg);

  return {
    providerName: 'asaas',

    async cashIn(input: CashInInput): Promise<CashInResult> {
      if (!input.asaasCustomerId) {
        throw new Error('asaas: cashIn requer asaasCustomerId (resolver customer antes do adapter)');
      }
      const payment = await http.post('/payments', {
        customer: input.asaasCustomerId,
        billingType: 'PIX',
        value: toReais(input.amountCents),
        dueDate: todayISO(),
        description: input.description,
        externalReference: input.externalId,
      });
      const providerRef = String(payment.id ?? '');
      if (!providerRef) throw new Error('asaas: POST /payments sem id na resposta');

      const qr = await http.get(`/payments/${encodeURIComponent(providerRef)}/pixQrCode`);
      const copyPaste = String(qr.payload ?? '');
      if (!copyPaste) throw new Error('asaas: pixQrCode sem payload');

      // Asaas não retorna a taxa do gateway na criação; netValue chega no webhook.
      return { providerRef, copyPaste, gatewayFeeCents: null };
    },

    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      if (input.pixKeyType === 'COPIAECOLA') {
        throw new Error('asaas: cashOut por copia-e-cola não suportado; use decode + chave');
      }
      const transfer = await http.post('/transfers', {
        operationType: 'PIX',
        pixAddressKey: input.pixKey,
        pixAddressKeyType: input.pixKeyType,
        value: toReais(input.amountCents),
        externalReference: input.externalId,
        ...(input.description ? { description: input.description } : {}),
      });
      const providerRef = String(transfer.id ?? '');
      const status = mapStatus(transfer.status);
      if (status === 'failed') {
        return { providerRef, status, failureReason: transfer.failReason ? String(transfer.failReason) : undefined };
      }
      return { providerRef, status };
    },

    async getBalance(): Promise<BalanceResult> {
      const json = await http.get('/finance/balance');
      return { availableCents: toCents(json.balance) };
    },

    async decode(copyPaste: string): Promise<DecodeResult> {
      const json = await http.post('/pix/qrCodes/decode', { payload: copyPaste });
      // Resposta traz os dados do recebedor em `payment` (conferir na sandbox; se vier
      // achatado na raiz, o fallback `json` cobre).
      const p = (json.payment ?? json) as Record<string, unknown>;
      return {
        beneficiaryName: String(p.name ?? p.beneficiaryName ?? ''),
        city: p.city != null ? String(p.city) : null,
        amountCents: p.value != null ? toCents(p.value) : null,
        pixKey: p.pixKey != null ? String(p.pixKey) : null,
        institution: p.bankName != null ? String(p.bankName) : null,
      };
    },

    async getTransaction(providerRef: string): Promise<ProviderTx> {
      const isTransfer = providerRef.startsWith('tra_');
      const json = await http.get(
        isTransfer
          ? `/transfers/${encodeURIComponent(providerRef)}`
          : `/payments/${encodeURIComponent(providerRef)}`,
      );
      return {
        providerRef: String(json.id ?? providerRef),
        type: isTransfer ? 'PIX_OUT' : 'PIX_IN',
        status: mapStatus(json.status),
        amountCents: toCents(json.value),
        gatewayFeeCents: null,
        netAmountCents: json.netValue != null ? toCents(json.netValue) : null,
        endToEndId: json.endToEndIdentifier != null ? String(json.endToEndIdentifier) : null,
        paidAt: json.paymentDate != null ? String(json.paymentDate) : null,
        counterparty: null,
      };
    },
  };
}
