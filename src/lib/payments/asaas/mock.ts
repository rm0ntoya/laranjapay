import type { PixProvider } from '../types';
import type { AsaasCustomersClient, AsaasPayer } from './customers';
import type { AsaasAddressKeysClient, AsaasAddressKey } from './address-keys';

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

/** Mock in-memory: cada create() gera uma EVP já ACTIVE (sem esperar ativação). */
export function createMockAsaasAddressKeys(): AsaasAddressKeysClient {
  let seq = 0;
  const store = new Map<string, AsaasAddressKey>();
  return {
    async create() {
      seq += 1;
      const key: AsaasAddressKey = {
        id: `addr_mock${seq}`, key: `evp-mock-${seq}`, type: 'EVP', status: 'ACTIVE',
        canBeDeleted: true, cannotBeDeletedReason: null,
      };
      store.set(key.id, key);
      return key;
    },
    async get(providerKeyId) {
      const k = store.get(providerKeyId);
      if (!k) throw new Error(`asaas mock: address key ${providerKeyId} não encontrada`);
      return k;
    },
    async list() {
      return Array.from(store.values());
    },
    async delete(providerKeyId) {
      const k = store.get(providerKeyId);
      if (k) store.set(providerKeyId, { ...k, status: 'DELETED' });
      return { status: 'DELETED' };
    },
    async getPixTransaction(id) {
      return {
        id, endToEndIdentifier: `E-mock-${id}`, value: 50, effectiveDate: new Date().toISOString(),
        status: 'DONE', type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: null, chargedFeeValue: 1.99,
        externalAccount: null,
      };
    },
    async lookupExternalKey(key, type) {
      // fixture do sandbox Asaas: única chave consultável lá
      if (key === '47996515839' || key === '+5547996515839') {
        return { ownerName: 'John Doe', ownerDocument: '***.965.158-**', bankName: 'Banco Mock', ispb: '00000000', keyType: type };
      }
      return null;
    },
  };
}
