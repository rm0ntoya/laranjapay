import { describe, it, expect } from "vitest";
import {
  fee,
  cashInFace,
  cashInNet,
  cashOut,
  aMax,
  MIN_CASH_IN_INVALID,
} from "@/domain/fee/fee-engine";
import type { FeeSchedule } from "@/domain/fee/fee-config";

const schedule: FeeSchedule = { percentBps: 200, fixedCents: 50 }; // 2% + R$0,50

describe("fee()", () => {
  it("computes percent (ceil) + fixed", () => {
    expect(fee(100000, schedule)).toBe(2050); // ceil(100000*200/10000)=2000 +50
    expect(fee(50000, schedule)).toBe(1050); // 1000 + 50
  });
  it("rounds the percentage up to the next cent", () => {
    // 333 * 200 / 10000 = 6.66 -> ceil 7 ; +50 = 57
    expect(fee(333, { percentBps: 200, fixedCents: 50 })).toBe(57);
  });
  it("is never below the fixed component", () => {
    expect(fee(1, { percentBps: 0, fixedCents: 50 })).toBe(50);
  });
  it("throws on invalid base", () => {
    expect(() => fee(-1, schedule)).toThrow();
    expect(() => fee(1.5, schedule)).toThrow();
  });
});

describe("cashInFace()", () => {
  it("payer pays V, user is credited V - fee", () => {
    const r = cashInFace(100000, schedule);
    expect(r.payerPaysCents).toBe(100000);
    expect(r.feeCents).toBe(2050);
    expect(r.netCreditCents).toBe(97950);
  });
  it("rejects when fee >= value (net would be <= 0)", () => {
    expect(() => cashInFace(50, schedule)).toThrow(MIN_CASH_IN_INVALID);
  });
});

describe("cashInNet() gross-up", () => {
  it("grosses up so user nets exactly N", () => {
    const r = cashInNet(100000, schedule); // 2% + R$0,50
    // espera face ~102092, fee 2092, net 100000
    expect(r.netCreditCents).toBe(100000);
    expect(r.payerPaysCents - r.feeCents).toBe(100000);
    expect(r.payerPaysCents).toBe(102092);
    expect(r.feeCents).toBe(2092);
  });
  it("exact invariant: face - fee(face) === desired net", () => {
    for (const net of [1, 99, 12345, 500000]) {
      const r = cashInNet(net, schedule);
      expect(r.payerPaysCents - r.feeCents).toBe(net);
    }
  });
});

describe("cashOut()", () => {
  it("debits amount + fee from balance", () => {
    const r = cashOut(50000, schedule); // R$500 + (2% + 0,50)
    expect(r.amountCents).toBe(50000);
    expect(r.feeCents).toBe(1050);
    expect(r.totalDebitCents).toBe(51050);
  });
});

describe("aMax()", () => {
  it("returns the largest A such that A + fee(A) <= balance", () => {
    const balance = 51050;
    const a = aMax(balance, schedule);
    expect(a).toBe(50000);
    expect(a + fee(a, schedule)).toBeLessThanOrEqual(balance);
    expect(a + 1 + fee(a + 1, schedule)).toBeGreaterThan(balance);
  });
  it("returns 0 when balance cannot cover even the fixed fee", () => {
    expect(aMax(40, schedule)).toBe(0); // fixed 50 > 40
  });
});
