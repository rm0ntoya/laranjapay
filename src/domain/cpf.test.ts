import { describe, it, expect } from 'vitest';
import { isValidCPF, normalizeCPF } from '@/src/domain/cpf';

describe('isValidCPF', () => {
  it('accepts valid CPFs (with and without mask)', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('52998224725')).toBe(true);
  });
  it('rejects invalid check digits', () => {
    expect(isValidCPF('529.982.247-24')).toBe(false);
  });
  it('rejects all-equal and wrong length', () => {
    expect(isValidCPF('111.111.111-11')).toBe(false);
    expect(isValidCPF('123')).toBe(false);
  });
});

describe('normalizeCPF', () => {
  it('strips non-digits', () => {
    expect(normalizeCPF('529.982.247-25')).toBe('52998224725');
  });
});
