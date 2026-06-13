import { describe, it, expect } from 'vitest';
import { fee, cashInFace, MIN_CASH_IN_INVALID } from '@/src/domain/fee/fee-engine';
import type { FeeSchedule } from '@/src/domain/fee/fee-config';

const schedule: FeeSchedule = { percentBps: 200, fixedCents: 50 }; // 2% + R$0,50

describe('fee()', () => {
  it('computes percent (ceil) + fixed', () => {
    expect(fee(100000, schedule)).toBe(2050); // ceil(100000*200/10000)=2000 +50
    expect(fee(50000, schedule)).toBe(1050);  // 1000 + 50
  });
  it('rounds the percentage up to the next cent', () => {
    // 333 * 200 / 10000 = 6.66 -> ceil 7 ; +50 = 57
    expect(fee(333, { percentBps: 200, fixedCents: 50 })).toBe(57);
  });
  it('is never below the fixed component', () => {
    expect(fee(1, { percentBps: 0, fixedCents: 50 })).toBe(50);
  });
  it('throws on invalid base', () => {
    expect(() => fee(-1, schedule)).toThrow();
    expect(() => fee(1.5, schedule)).toThrow();
  });
});

describe('cashInFace()', () => {
  it('payer pays V, user is credited V - fee', () => {
    const r = cashInFace(100000, schedule);
    expect(r.payerPaysCents).toBe(100000);
    expect(r.feeCents).toBe(2050);
    expect(r.netCreditCents).toBe(97950);
  });
  it('rejects when fee >= value (net would be <= 0)', () => {
    expect(() => cashInFace(50, schedule)).toThrow(MIN_CASH_IN_INVALID);
  });
});
