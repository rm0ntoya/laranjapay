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

import { validateAddress } from '@/lib/crypto/assets';

describe('validateAddress', () => {
  it('aceita endereço Tron válido', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(validateAddress('TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr', a)).toBe(true);
  });
  it('rejeita endereço EVM numa carteira Tron (erro de rede)', () => {
    const a = getAsset('USDT', 'tron')!;
    expect(validateAddress('0x52908400098527886E0F7030069857D2E4169EE7', a)).toBe(false);
  });
  it('aceita endereço EVM válido na Polygon', () => {
    const a = getAsset('USDT', 'polygon')!;
    expect(validateAddress('0x52908400098527886E0F7030069857D2E4169EE7', a)).toBe(true);
  });
  it('aceita BTC bech32 e legacy', () => {
    const a = getAsset('BTC', 'bitcoin')!;
    expect(validateAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', a)).toBe(true);
    expect(validateAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', a)).toBe(true);
  });
});

import { quickAddFor } from '@/lib/crypto/assets';

describe('quickAddFor', () => {
  it('BTC: incrementos pequenos', () => {
    expect(quickAddFor(getAsset('BTC', 'bitcoin')!)).toEqual(['0.00001', '0.00005', '0.0001', '0.0005']);
  });
  it('USDT: incrementos inteiros', () => {
    expect(quickAddFor(getAsset('USDT', 'tron')!)).toEqual(['1', '5', '10', '50']);
  });
  it('ETH: incrementos médios', () => {
    expect(quickAddFor(getAsset('ETH', 'ethereum')!)).toEqual(['0.001', '0.005', '0.01', '0.05']);
  });
  it('ativo genérico usa fallback', () => {
    const out = quickAddFor(getAsset('SOL', 'solana')!);
    expect(out).toHaveLength(4);
    expect(out.every((s) => /^\d+(\.\d+)?$/.test(s))).toBe(true);
  });
});
