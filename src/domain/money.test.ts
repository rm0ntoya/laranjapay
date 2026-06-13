import { describe, it, expect } from 'vitest';
import { formatBRL, parseBRLToCents, assertCents, isValidCents } from '@/src/domain/money';

describe('formatBRL', () => {
  it('formats integer cents as BRL currency', () => {
    expect(formatBRL(100000)).toBe('R$ 1.000,00');
    expect(formatBRL(97950)).toBe('R$ 979,50');
    expect(formatBRL(0)).toBe('R$ 0,00');
    expect(formatBRL(5)).toBe('R$ 0,05');
  });
});

describe('parseBRLToCents', () => {
  it('parses masked BRL string to integer cents', () => {
    expect(parseBRLToCents('1.000,00')).toBe(100000);
    expect(parseBRLToCents('R$ 979,50')).toBe(97950);
    expect(parseBRLToCents('0,05')).toBe(5);
    expect(parseBRLToCents('10')).toBe(1000); // "10" => R$10,00
  });
  it('returns 0 for empty/garbage', () => {
    expect(parseBRLToCents('')).toBe(0);
    expect(parseBRLToCents('abc')).toBe(0);
  });
});

describe('isValidCents / assertCents', () => {
  it('accepts non-negative safe integers', () => {
    expect(isValidCents(0)).toBe(true);
    expect(isValidCents(100000)).toBe(true);
  });
  it('rejects negatives, floats, NaN', () => {
    expect(isValidCents(-1)).toBe(false);
    expect(isValidCents(10.5)).toBe(false);
    expect(isValidCents(Number.NaN)).toBe(false);
  });
  it('assertCents throws on invalid', () => {
    expect(() => assertCents(-5)).toThrow();
    expect(() => assertCents(1.5)).toThrow();
  });
});
