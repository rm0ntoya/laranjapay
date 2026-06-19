import { describe, it, expect } from 'vitest';
import { isFullyVerified, requireVerified } from '@/lib/verification-gate';
import { DomainError } from '@/lib/errors';

const base = { emailVerified: true, kycStatus: 'approved' as const };

describe('isFullyVerified', () => {
  it('true só com email verificado E kyc approved', () => {
    expect(isFullyVerified(base)).toBe(true);
    expect(isFullyVerified({ ...base, emailVerified: false })).toBe(false);
    expect(isFullyVerified({ ...base, kycStatus: 'pending' })).toBe(false);
  });
});

describe('requireVerified', () => {
  it('não lança quando verificado', () => {
    expect(() => requireVerified(base)).not.toThrow();
  });
  it('lança NOT_VERIFIED quando incompleto', () => {
    try { requireVerified({ ...base, emailVerified: false }); expect.fail('deveria lançar'); }
    catch (e) { expect(e).toBeInstanceOf(DomainError); expect((e as DomainError).code).toBe('NOT_VERIFIED'); }
  });
});
