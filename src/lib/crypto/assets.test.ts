import { describe, it, expect } from 'vitest';
import { getAsset, toBaseUnits, fromBaseUnits, listAssets } from '@/lib/crypto/assets';

describe('getAsset', () => {
  it('resolve por symbol+network', () => {
    expect(getAsset('USDT', 'tron')?.decimals).toBe(6);
    expect(getAsset('BTC', 'bitcoin')?.decimals).toBe(8);
    expect(getAsset('ETH', 'ethereum')?.decimals).toBe(18);
  });
  it('retorna undefined p/ par inexistente', () => {
    expect(getAsset('BTC', 'tron')).toBeUndefined();
  });
});

describe('toBaseUnits / fromBaseUnits (sem float drift)', () => {
  it('USDT 6 casas', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(toBaseUnits('1.5', a)).toBe(1_500_000n);
    expect(toBaseUnits('0.000001', a)).toBe(1n);
    expect(fromBaseUnits(1_500_000n, a)).toBe('1.5');
    expect(fromBaseUnits(1n, a)).toBe('0.000001');
  });
  it('BTC 8 casas', () => {
    const a = getAsset('BTC', 'bitcoin')!;
    expect(toBaseUnits('0.00000001', a)).toBe(1n);
    expect(fromBaseUnits(123_456_789n, a)).toBe('1.23456789');
  });
  it('ETH 18 casas sem perda', () => {
    const a = getAsset('ETH', 'ethereum')!;
    expect(toBaseUnits('1', a)).toBe(1_000_000_000_000_000_000n);
    expect(fromBaseUnits(1_000_000_000_000_000_000n, a)).toBe('1');
  });
  it('trunca casas excedentes (não arredonda p/ cima)', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(toBaseUnits('1.9999999', a)).toBe(1_999_999n);
  });
  it('rejeita valor negativo ou não-numérico', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(() => toBaseUnits('-1', a)).toThrow();
    expect(() => toBaseUnits('abc', a)).toThrow();
  });
  it('remove zeros à direita na exibição', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(fromBaseUnits(1_000_000n, a)).toBe('1');
    expect(fromBaseUnits(1_200_000n, a)).toBe('1.2');
  });
});

describe('listAssets', () => {
  it('lista todos os ativos habilitados', () => {
    const all = listAssets();
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(all.every((a) => a.enabled)).toBe(true);
  });
});
