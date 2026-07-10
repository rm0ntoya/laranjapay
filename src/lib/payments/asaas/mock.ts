import type { PixProvider } from '../types';
import type { AsaasCustomersClient, AsaasPayer } from './customers';

/** Mock determinístico do adapter Asaas. Sem rede. Usado quando ASAAS_API_KEY não está definido. */
export function createMockAsaas(): PixProvider {
  let seq = 0;
  return {
    providerName: 'asaas',
    async cashIn(input) {
      seq += 1;
      return {
        providerRef: `pay_mock${seq}`,
        copyPaste: `00020126asaas...${input.externalId}`,
        gatewayFeeCents: null,
      };
    },
    async cashOut() {
      seq += 1;
      return { providerRef: `tra_mock${seq}`, status: 'pending' };
    },
    async getBalance() {
      return { availableCents: 1_000_000 };
    },
    async decode() {
      return {
        beneficiaryName: 'Mock Asaas Beneficiário',
        city: 'SAO PAULO',
        amountCents: null,
        pixKey: 'mock@asaas.com',
        institution: 'Asaas Mock',
      };
    },
    async getTransaction(providerRef) {
      return {
        providerRef,
        type: providerRef.startsWith('tra_') ? 'PIX_OUT' : 'PIX_IN',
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

/** Mock in-memory do client de customers: dedupe por (groupName, cpfCnpj), igual ao real. */
export function createMockAsaasCustomers(): AsaasCustomersClient {
  let seq = 0;
  const byKey = new Map<string, string>();
  const byExtRef = new Map<string, string>();
  return {
    async create(payer: AsaasPayer, groupName: string, externalReference?: string) {
      seq += 1;
      const id = `cus_mock${seq}`;
      byKey.set(`${groupName}:${payer.cpfCnpj}`, id);
      if (externalReference) byExtRef.set(externalReference, id);
      return id;
    },
    async find(filter) {
      if (filter.externalReference) return byExtRef.get(filter.externalReference) ?? null;
      if (filter.cpfCnpj) return byKey.get(`${filter.groupName ?? ''}:${filter.cpfCnpj}`) ?? null;
      return null;
    },
  };
}
