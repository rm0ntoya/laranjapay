import type { AsaasPayerInput } from '@/services/asaas-customer';

const INCOMPLETE_MSG =
  'Dados do pagador incompletos: ao informar qualquer dado do cliente, envie também os campos obrigatórios name e cpf_cnpj.';

export type ParsePayerResult =
  | { ok: true; payer?: AsaasPayerInput }
  | { ok: false; code: 'ASAAS_PAYER_INCOMPLETE'; message: string };

/**
 * Extrai `payer` do body da API v2 (spec §7.4/§7.5). Regra: nenhum dado → ok sem payer
 * (Cliente Fixo decide depois); qualquer dado presente → name + cpf_cnpj obrigatórios.
 */
export function parseAsaasPayer(body: Record<string, unknown>): ParsePayerResult {
  const raw = body.payer;
  if (raw === undefined || raw === null) return { ok: true, payer: undefined };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'ASAAS_PAYER_INCOMPLETE', message: INCOMPLETE_MSG };
  }
  const p = raw as Record<string, unknown>;
  const hasAny = ['name', 'cpf_cnpj', 'email', 'phone'].some((k) => p[k] !== undefined && p[k] !== null && p[k] !== '');
  if (!hasAny) return { ok: true, payer: undefined };

  const name = typeof p.name === 'string' ? p.name.trim() : '';
  const cpfCnpj = typeof p.cpf_cnpj === 'string' ? p.cpf_cnpj.replace(/\D/g, '') : '';
  if (!name || (cpfCnpj.length !== 11 && cpfCnpj.length !== 14)) {
    return { ok: false, code: 'ASAAS_PAYER_INCOMPLETE', message: INCOMPLETE_MSG };
  }
  return {
    ok: true,
    payer: {
      name,
      cpfCnpj,
      ...(typeof p.email === 'string' && p.email ? { email: p.email } : {}),
      ...(typeof p.phone === 'string' && p.phone ? { phone: p.phone.replace(/\D/g, '') } : {}),
    },
  };
}
