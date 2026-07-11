import { createAsaasHttp, type AsaasHttpConfig } from './http';
import type { AsaasDictKeyType } from '@/domain/pix';

export interface AsaasDictLookupResult {
  ownerName: string;
  ownerDocument: string;
  bankName: string;
  ispb: string;
  keyType: string;
}

export interface AsaasPixTransactionExternalAccount {
  name: string | null;
  cpfCnpj: string | null;
  ispbName: string | null;
}

export interface AsaasAddressKey {
  id: string;
  key: string;
  type: string;
  status: string;
  canBeDeleted: boolean;
  cannotBeDeletedReason: string | null;
}

export interface AsaasPixTransaction {
  id: string;
  endToEndIdentifier: string;
  value: number;
  effectiveDate: string | null;
  status: string;
  type: string;
  originType: string;
  addressKey: string | null;
  chargedFeeValue: number;
  /** Contraparte da transação (pra CREDIT: quem pagou) — nome, doc mascarado, banco. */
  externalAccount: AsaasPixTransactionExternalAccount | null;
}

export interface AsaasAddressKeysClient {
  /** POST /pix/addressKeys { type: 'EVP' }. */
  create(): Promise<AsaasAddressKey>;
  get(providerKeyId: string): Promise<AsaasAddressKey>;
  list(): Promise<AsaasAddressKey[]>;
  delete(providerKeyId: string): Promise<{ status: string }>;
  getPixTransaction(id: string): Promise<AsaasPixTransaction>;
  /** GET /pix/addressKeys/external — consulta DICT. null = chave não registrada nesse tipo (404). */
  lookupExternalKey(key: string, type: AsaasDictKeyType): Promise<AsaasDictLookupResult | null>;
}

function toAddressKey(json: Record<string, unknown>): AsaasAddressKey {
  return {
    id: String(json.id ?? ''),
    key: String(json.key ?? ''),
    type: String(json.type ?? ''),
    status: String(json.status ?? ''),
    canBeDeleted: Boolean(json.canBeDeleted),
    cannotBeDeletedReason: json.cannotBeDeletedReason != null ? String(json.cannotBeDeletedReason) : null,
  };
}

export function createAsaasAddressKeys(cfg: AsaasHttpConfig): AsaasAddressKeysClient {
  const http = createAsaasHttp(cfg);
  return {
    async create() {
      const json = await http.post('/pix/addressKeys', { type: 'EVP' });
      const key = toAddressKey(json);
      if (!key.id) throw new Error('asaas: POST /pix/addressKeys sem id na resposta');
      return key;
    },

    async get(providerKeyId) {
      const json = await http.get(`/pix/addressKeys/${encodeURIComponent(providerKeyId)}`);
      return toAddressKey(json);
    },

    async list() {
      const json = await http.get('/pix/addressKeys');
      const data = Array.isArray(json.data) ? (json.data as Array<Record<string, unknown>>) : [];
      return data.map(toAddressKey);
    },

    async delete(providerKeyId) {
      const json = await http.del(`/pix/addressKeys/${encodeURIComponent(providerKeyId)}`);
      return { status: String(json.status ?? '') };
    },

    async getPixTransaction(id) {
      const json = await http.get(`/pix/transactions/${encodeURIComponent(id)}`);
      return {
        id: String(json.id ?? id),
        endToEndIdentifier: String(json.endToEndIdentifier ?? ''),
        value: Number(json.value ?? 0),
        effectiveDate: json.effectiveDate != null ? String(json.effectiveDate) : null,
        status: String(json.status ?? ''),
        type: String(json.type ?? ''),
        originType: String(json.originType ?? ''),
        addressKey: json.addressKey != null ? String(json.addressKey) : null,
        chargedFeeValue: Number(json.chargedFeeValue ?? 0),
        externalAccount: json.externalAccount != null
          ? (() => {
              const ea = json.externalAccount as Record<string, unknown>;
              return {
                name: ea.name != null ? String(ea.name) : null,
                cpfCnpj: ea.cpfCnpj != null ? String(ea.cpfCnpj) : null,
                ispbName: ea.ispbName != null ? String(ea.ispbName) : null,
              };
            })()
          : null,
      };
    },

    async lookupExternalKey(key, type) {
      try {
        const json = await http.get(`/pix/addressKeys/external?type=${encodeURIComponent(type)}&key=${encodeURIComponent(key)}`);
        const owner = (json.owner ?? {}) as Record<string, unknown>;
        const fi = (json.financialInstitution ?? {}) as Record<string, unknown>;
        const bank = (fi.bank ?? {}) as Record<string, unknown>;
        return {
          ownerName: String(owner.name ?? ''),
          ownerDocument: String(owner.cpfCnpj ?? ''),
          bankName: String(bank.name ?? json.ispbName ?? ''),
          ispb: String(json.ispb ?? ''),
          keyType: String(json.type ?? type),
        };
      } catch (err) {
        // 404 = chave não registrada nesse tipo — resultado de negócio, não erro.
        if (err instanceof Error && /\(404\)/.test(err.message)) return null;
        throw err;
      }
    },
  };
}
