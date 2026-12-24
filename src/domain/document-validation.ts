/** Validação de CPF/CNPJ por dígito verificador (algoritmo módulo 11, receita federal).
 *  Puro/determinístico — sem I/O, sem consulta a nenhum órgão externo (isso é só
 *  matemática de dígito verificador, não confirma que o documento existe ou está ativo). */

function onlyDigits(v: string): string {
  return v.replace(/\D/g, '');
}

/** Sequências como "11111111111" passam no cálculo de dígito verificador mas nunca
 *  são CPFs válidos emitidos — a Receita as rejeita. */
function isAllSameDigit(digits: string): boolean {
  return /^(\d)\1+$/.test(digits);
}

export function isValidCPF(raw: string): boolean {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11 || isAllSameDigit(cpf)) return false;

  const calcDigit = (base: string): number => {
    let sum = 0;
    let weight = base.length + 1;
    for (const ch of base) {
      sum += Number(ch) * weight;
      weight--;
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(cpf.slice(0, 9));
  const d2 = calcDigit(cpf.slice(0, 9) + d1);
  return cpf === cpf.slice(0, 9) + String(d1) + String(d2);
}

export function isValidCNPJ(raw: string): boolean {
  const cnpj = onlyDigits(raw);
  if (cnpj.length !== 14 || isAllSameDigit(cnpj)) return false;

  const calcDigit = (base: string): number => {
    const weights = base.length === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < base.length; i++) sum += Number(base[i]) * weights[i];
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(cnpj.slice(0, 12));
  const d2 = calcDigit(cnpj.slice(0, 12) + d1);
  return cnpj === cnpj.slice(0, 12) + String(d1) + String(d2);
}

export type DocumentKind = 'cpf' | 'cnpj' | 'invalid_length';

/** Detecta o tipo pelo tamanho (11 = CPF, 14 = CNPJ) e valida o dígito verificador. */
export function validateDocument(raw: string): { kind: DocumentKind; valid: boolean; digits: string } {
  const digits = onlyDigits(raw);
  if (digits.length === 11) return { kind: 'cpf', valid: isValidCPF(digits), digits };
  if (digits.length === 14) return { kind: 'cnpj', valid: isValidCNPJ(digits), digits };
  return { kind: 'invalid_length', valid: false, digits };
}

export function formatCPF(raw: string): string {
  const d = onlyDigits(raw).slice(0, 11);
  let out = d.slice(0, 3);
  if (d.length > 3) out += `.${d.slice(3, 6)}`;
  if (d.length > 6) out += `.${d.slice(6, 9)}`;
  if (d.length > 9) out += `-${d.slice(9, 11)}`;
  return out;
}

export function formatCNPJ(raw: string): string {
  const d = onlyDigits(raw).slice(0, 14);
  let out = d.slice(0, 2);
  if (d.length > 2) out += `.${d.slice(2, 5)}`;
  if (d.length > 5) out += `.${d.slice(5, 8)}`;
  if (d.length > 8) out += `/${d.slice(8, 12)}`;
  if (d.length > 12) out += `-${d.slice(12, 14)}`;
  return out;
}

/** Formata progressivamente enquanto digita — decide CPF vs CNPJ pelo nº de dígitos já digitados. */
export function formatDocumentProgressive(raw: string): string {
  const digits = onlyDigits(raw);
  if (digits.length > 11) return formatCNPJ(digits);
  return formatCPF(digits);
}

/** Mascara o documento pra exibição (LGPD): mantém 3 primeiros e os 2 últimos dígitos visíveis. */
export function maskDocument(raw: string): string {
  const digits = onlyDigits(raw);
  if (digits.length === 11) {
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  }
  if (digits.length === 14) {
    return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/****-${digits.slice(12, 14)}`;
  }
  return '*'.repeat(Math.max(digits.length - 2, 0)) + digits.slice(-2);
}
