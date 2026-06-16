export type DiscountType = 'percent' | 'fixed';

/** Normaliza código: trim, upper, sem espaços. */
export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/** Desconto em centavos. percent→discountValue em bps; fixed→discountValue em cents.
 *  Sempre clampa em [0, baseCents-1] para nunca zerar/inverter o preço. */
export function computeDiscountCents(baseCents: number, type: DiscountType, discountValue: number): number {
  let d: number;
  if (type === 'percent') {
    d = Math.floor((baseCents * discountValue) / 10000);
  } else {
    d = discountValue;
  }
  if (d < 0) d = 0;
  if (d > baseCents - 1) d = baseCents - 1;
  return d;
}
