/** Dinheiro é SEMPRE inteiro de centavos. Nunca float em aritmética financeira. */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function isValidCents(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

export function assertCents(value: number): void {
  if (!Number.isInteger(value)) throw new Error(`cents must be integer, got ${value}`);
  if (value < 0) throw new Error(`cents must be >= 0, got ${value}`);
  if (value > Number.MAX_SAFE_INTEGER) throw new Error(`cents overflow: ${value}`);
}

export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** Aceita "1.000,00", "R$ 979,50", "10" (=> 1000). Dígitos => centavos quando há vírgula;
 *  sem vírgula, interpreta como reais inteiros. */
export function parseBRLToCents(input: string): number {
  if (!input) return 0;
  const cleaned = input.replace(/[^\d,]/g, '');
  if (!cleaned) return 0;
  if (cleaned.includes(',')) {
    const [intPart, fracRaw = ''] = cleaned.split(',');
    const frac = (fracRaw + '00').slice(0, 2);
    const cents = Number(intPart || '0') * 100 + Number(frac || '0');
    return Number.isFinite(cents) ? cents : 0;
  }
  const reais = Number(cleaned);
  return Number.isFinite(reais) ? reais * 100 : 0;
}
