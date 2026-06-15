import { describe, it, expect } from 'vitest';
import { centsToReais, reaisToCents } from '@/adapters/money';

describe('money adapter', () => {
  it('centsToReais', () => {
    expect(centsToReais(18490)).toBe(184.9);
  });

  it('reaisToCents arredonda', () => {
    expect(reaisToCents(184.9)).toBe(18490);
  });

  it('reaisToCents rejeita negativo', () => {
    expect(() => reaisToCents(-1)).toThrow();
  });

  it('round-trip', () => {
    expect(centsToReais(reaisToCents(2847.3))).toBe(2847.3);
  });
});
