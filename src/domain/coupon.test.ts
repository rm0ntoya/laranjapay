import { describe, it, expect } from 'vitest';
import { normalizeCouponCode, computeDiscountCents } from './coupon';

describe('normalizeCouponCode', () => {
  it('trim + upper + remove espaços internos', () => {
    expect(normalizeCouponCode('  bem vindo10 ')).toBe('BEMVINDO10');
  });
});

describe('computeDiscountCents', () => {
  it('percent: 15% de 10000 = 1500', () => {
    expect(computeDiscountCents(10000, 'percent', 1500)).toBe(1500);
  });
  it('percent arredonda para baixo', () => {
    expect(computeDiscountCents(999, 'percent', 1000)).toBe(99); // floor(99.9)
  });
  it('fixed: desconta o valor fixo', () => {
    expect(computeDiscountCents(10000, 'fixed', 2500)).toBe(2500);
  });
  it('fixed nunca zera/inverte o preço (clamp em base-1)', () => {
    expect(computeDiscountCents(2000, 'fixed', 5000)).toBe(1999);
  });
  it('percent 100% clampa em base-1', () => {
    expect(computeDiscountCents(2000, 'percent', 10000)).toBe(1999);
  });
});
