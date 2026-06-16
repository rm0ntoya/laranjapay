import { describe, it, expect } from 'vitest';
import { generateSlug, isValidHexColor, resolveBasePriceCents } from './payment-link';

describe('generateSlug', () => {
  it('gera 12 chars URL-safe', () => {
    const s = generateSlug();
    expect(s).toMatch(/^[0-9a-zA-Z]{12}$/);
  });
  it('gera valores distintos', () => {
    expect(generateSlug()).not.toBe(generateSlug());
  });
});

describe('isValidHexColor', () => {
  it('aceita #rrggbb', () => { expect(isValidHexColor('#10b981')).toBe(true); });
  it('rejeita sem #', () => { expect(isValidHexColor('10b981')).toBe(false); });
  it('rejeita tamanho errado', () => { expect(isValidHexColor('#fff')).toBe(false); });
  it('rejeita não-hex', () => { expect(isValidHexColor('#zzzzzz')).toBe(false); });
});

describe('resolveBasePriceCents', () => {
  it('modo fixed usa amountCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'fixed', amountCents: 5000 })).toBe(5000);
  });
  it('modo product usa productPriceCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'product', productPriceCents: 3000 })).toBe(3000);
  });
  it('modo open usa o valor do comprador dentro da faixa', () => {
    expect(resolveBasePriceCents({ priceMode: 'open', buyerAmountCents: 2500, minAmountCents: 1000, maxAmountCents: 5000 })).toBe(2500);
  });
  it('modo open rejeita abaixo do mínimo', () => {
    expect(() => resolveBasePriceCents({ priceMode: 'open', buyerAmountCents: 500, minAmountCents: 1000, maxAmountCents: 5000 })).toThrow();
  });
  it('modo open rejeita acima do máximo', () => {
    expect(() => resolveBasePriceCents({ priceMode: 'open', buyerAmountCents: 9000, minAmountCents: 1000, maxAmountCents: 5000 })).toThrow();
  });
  it('rejeita preço <= 0', () => {
    expect(() => resolveBasePriceCents({ priceMode: 'fixed', amountCents: 0 })).toThrow();
  });
});
