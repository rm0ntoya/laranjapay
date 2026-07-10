import { createAsaasHttp, type AsaasHttpConfig } from './http';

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
}

export interface AsaasAddressKeysClient {
  /** POST /pix/addressKeys { type: 'EVP' }. */
  create(): Promise<AsaasAddressKey>;
  get(providerKeyId: string): Promise<AsaasAddressKey>;
  list(): Promise<AsaasAddressKey[]>;
  delete(providerKeyId: string): Promise<{ status: string }>;
  getPixTransaction(id: string): Promise<AsaasPixTransaction>;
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
      };
    },
  };
}
