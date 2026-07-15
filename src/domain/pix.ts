export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';

/** Detecta o tipo de uma chave PIX a partir do seu formato. Heurística para a UI;
 *  o backend revalida. CPF (11 díg), CNPJ (14 díg), e-mail (@), telefone (+55/10-11 díg
 *  com DDD), senão chave aleatória (UUID/hex). */
export function detectPixKeyType(raw: string): PixKeyType {
  const key = raw.trim();
  if (key.includes('@')) return 'email';
  const digits = key.replace(/\D/g, '');
  if (/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(key)) return 'random';
  if (key.startsWith('+') || /^55\d{10,11}$/.test(digits)) return 'phone';
  if (digits.length === 11 && (key.startsWith('(') || /^\d{2}9/.test(digits))) return 'phone';
  if (digits.length === 14) return 'cnpj';
  if (digits.length === 11) return 'cpf';
  if (digits.length === 10) return 'phone';
  return 'random';
}

/** Rótulo pt-BR do tipo de chave. */
export function pixKeyTypeLabel(t: PixKeyType): string {
  return { cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', phone: 'Telefone', random: 'Chave aleatória' }[t];
}

/** Mascara uma chave PIX para exibição (lista de contatos, extrato). Nunca usar o resultado para envio. */
export function maskPixKey(pixKey: string, pixKeyType: string): string {
  if (pixKeyType === 'email') {
    const at = pixKey.indexOf('@');
    if (at <= 0) return '*'.repeat(pixKey.length);
    const user = pixKey.slice(0, at);
    const domain = pixKey.slice(at + 1);
    return `${user.slice(0, 1)}${'*'.repeat(Math.max(user.length - 1, 1))}@${domain}`;
  }
  if (pixKey.length <= 4) return '*'.repeat(pixKey.length);
  return '*'.repeat(pixKey.length - 4) + pixKey.slice(-4);
}

export type AsaasDictKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP';

/** 11 dígitos sem +55 nem indicativo claro de telefone é ambíguo: pode ser celular ou
 *  CPF. A UI usa isto pra EXIGIR que o usuário escolha o tipo antes da consulta DICT. */
export function isAmbiguousPixKey(raw: string): boolean {
  const key = raw.trim();
  if (key.includes('@') || key.startsWith('+')) return false;
  if (/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(key)) return false;
  return key.replace(/\D/g, '').length === 11;
}

/** Candidatos de consulta DICT (Asaas), em ordem de tentativa. Regra do produto:
 *  11 dígitos é ambíguo (celular sem +55 OU CPF) → o tipo `preferred` (escolhido pelo
 *  usuário na UI) vem primeiro e o outro fica de fallback; sem preferência, PHONE
 *  primeiro. Os demais formatos têm 1 candidato só. Telefone vai em E.164 (+55...) —
 *  é como o DICT registra chaves de telefone no Brasil. */
export function pixKeyLookupCandidates(
  raw: string,
  preferred?: 'PHONE' | 'CPF',
): Array<{ type: AsaasDictKeyType; key: string }> {
  const key = raw.trim();
  if (key.includes('@')) return [{ type: 'EMAIL', key }];
  if (/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(key)) {
    return [{ type: 'EVP', key }];
  }
  const digits = key.replace(/\D/g, '');
  const toE164 = (d: string) => (d.startsWith('55') && d.length >= 12 ? `+${d}` : `+55${d}`);
  if (key.startsWith('+')) return [{ type: 'PHONE', key: toE164(digits) }];
  if (digits.length === 14) return [{ type: 'CNPJ', key: digits }];
  if (digits.length === 12 || digits.length === 13) return [{ type: 'PHONE', key: toE164(digits) }];
  if (digits.length === 11) {
    const phone = { type: 'PHONE' as const, key: toE164(digits) };
    const cpf = { type: 'CPF' as const, key: digits };
    return preferred === 'CPF' ? [cpf, phone] : [phone, cpf];
  }
  if (digits.length === 10) return [{ type: 'PHONE', key: toE164(digits) }];
  return [{ type: 'EVP', key }];
}
