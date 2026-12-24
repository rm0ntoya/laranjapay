import { describe, it, expect } from 'vitest';
import { simulateNetReceived, simulateGrossNeeded } from './simulate';

const FEE = { percentBps: 200, fixedCents: 50 }; // 2% + R$0,50

describe('simulateNetReceived', () => {
  it('calcula líquido de R$100,00 com 2% + R$0,50', () => {
    // 100,00 -> taxa = 2,00 + 0,50 = 2,50 -> líquido 97,50
    const r = simulateNetReceived(10000, FEE);
    expect(r).toEqual({ grossCents: 10000, feeCents: 250, netCents: 9750 });
  });

  it('taxa nunca deixa o líquido negativo em valores minúsculos', () => {
    const r = simulateNetReceived(10, FEE); // R$0,10
    expect(r.netCents).toBeGreaterThanOrEqual(0);
    expect(r.feeCents).toBeLessThanOrEqual(10);
  });

  it('valor negativo retorna zero', () => {
    expect(simulateNetReceived(-100, FEE)).toEqual({ grossCents: 0, feeCents: 0, netCents: 0 });
  });

  it('taxa zerada devolve o valor cheio', () => {
    const r = simulateNetReceived(5000, { percentBps: 0, fixedCents: 0 });
    expect(r).toEqual({ grossCents: 5000, feeCents: 0, netCents: 5000 });
  });
});

describe('simulateGrossNeeded', () => {
  it('é o inverso de simulateNetReceived (arredondando pra cima)', () => {
    const gross = simulateGrossNeeded(9750, FEE);
    const back = simulateNetReceived(gross, FEE);
    expect(back.netCents).toBeGreaterThanOrEqual(9750);
  });

  it('taxa de 100% retorna Infinity (impossível)', () => {
    expect(simulateGrossNeeded(1000, { percentBps: 10000, fixedCents: 0 })).toBe(Infinity);
  });
});
