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
