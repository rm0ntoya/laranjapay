import { createAsaasHttp, type AsaasHttpConfig } from './http';

export interface AsaasPayer {
  name: string;
  /** Normalizado: só dígitos (11 ou 14). */
  cpfCnpj: string;
  email?: string;
  phone?: string;
}

export interface AsaasCustomersClient {
  /** POST /customers. Retorna o id (cus_...). Sempre notificationDisabled: quem fala com o pagador é o LaranjaPay. */
  create(payer: AsaasPayer, groupName: string, externalReference?: string): Promise<string>;
  /** GET /customers com filtros. Primeiro resultado não-deletado ou null. */
  find(filter: { cpfCnpj?: string; groupName?: string; externalReference?: string }): Promise<string | null>;
}

export function createAsaasCustomers(cfg: AsaasHttpConfig): AsaasCustomersClient {
  const http = createAsaasHttp(cfg);
  return {
    async create(payer, groupName, externalReference) {
      const json = await http.post('/customers', {
        name: payer.name,
        cpfCnpj: payer.cpfCnpj,
        ...(payer.email ? { email: payer.email } : {}),
        ...(payer.phone ? { mobilePhone: payer.phone } : {}),
        groupName,
        ...(externalReference ? { externalReference } : {}),
        notificationDisabled: true,
      });
      const id = String(json.id ?? '');
      if (!id) throw new Error('asaas: POST /customers sem id na resposta');
      return id;
    },

    async find(filter) {
      const params = new URLSearchParams({ limit: '10' });
      if (filter.cpfCnpj) params.set('cpfCnpj', filter.cpfCnpj);
      if (filter.groupName) params.set('groupName', filter.groupName);
      if (filter.externalReference) params.set('externalReference', filter.externalReference);
      const json = await http.get(`/customers?${params.toString()}`);
      const data = Array.isArray(json.data) ? (json.data as Array<Record<string, unknown>>) : [];
      const hit = data.find((c) => !c.deleted);
      return hit ? String(hit.id) : null;
    },
  };
}
