import { describe, it, expect } from 'vitest';
import { TIERS_CENTS, tierAtual, proximoTier, progressoPct } from '@/lib/achievements/tiers';

describe('tiers', () => {
  it('marcos esperados em centavos', () => {
    expect(TIERS_CENTS).toEqual([0, 1_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000]);
  });
  it('tierAtual = maior marco cruzado', () => {
    expect(tierAtual(0)).toBe(0);
    expect(tierAtual(999_999)).toBe(0);
    expect(tierAtual(1_000_000)).toBe(1_000_000);
    expect(tierAtual(4_200_000)).toBe(1_000_000);
    expect(tierAtual(2_000_000_000)).toBe(1_000_000_000);
  });
  it('proximoTier = próximo marco ou null no topo', () => {
    expect(proximoTier(0)).toBe(1_000_000);
    expect(proximoTier(1_000_000)).toBe(10_000_000);
    expect(proximoTier(1_000_000_000)).toBeNull();
    expect(proximoTier(2_000_000_000)).toBeNull();
  });
  it('progressoPct dentro da faixa atual (0-100)', () => {
    expect(progressoPct(0)).toBe(0);
    expect(progressoPct(500_000)).toBe(50);     // metade de 0->10k
    expect(progressoPct(1_000_000)).toBe(0);     // recém atingiu 10k, 0% rumo a 100k
    expect(progressoPct(1_000_000_000)).toBe(100); // topo
  });
});
