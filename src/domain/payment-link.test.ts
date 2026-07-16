import { describe, it, expect } from 'vitest';
import { generateSlug, isValidHexColor, resolveBasePriceCents, resolvePlanPrice } from './payment-link';
import { DomainError } from '@/lib/errors';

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
  it('modo offer usa offerPriceCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'offer', offerPriceCents: 3000 })).toBe(3000);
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

describe('resolvePlanPrice', () => {
  it('plano fixed sempre retorna o amountCents do plano, ignorando qualquer valor do comprador', () => {
    const plan = { priceMode: 'fixed' as const, amountCents: 5900, minAmountCents: null, maxAmountCents: null };
    // Mesmo se o comprador mandar um valor diferente (ex.: manipulação de request),
    // o preço do plano fixo NUNCA é substituído — essa é a correção da vulnerabilidade
    // encontrada no sistema antigo (Creator aceitava amountCents arbitrário do cliente).
    expect(resolvePlanPrice(plan, 100)).toBe(5900);
    expect(resolvePlanPrice(plan, undefined)).toBe(5900);
  });

  it('plano open respeita buyerAmountCents dentro da faixa', () => {
    const plan = { priceMode: 'open' as const, amountCents: null, minAmountCents: 500, maxAmountCents: 10000 };
    expect(resolvePlanPrice(plan, 2000)).toBe(2000);
  });

  it('plano open rejeita valor abaixo do mínimo', () => {
    const plan = { priceMode: 'open' as const, amountCents: null, minAmountCents: 500, maxAmountCents: 10000 };
    expect(() => resolvePlanPrice(plan, 100)).toThrow(DomainError);
  });

  it('plano open rejeita valor acima do máximo', () => {
    const plan = { priceMode: 'open' as const, amountCents: null, minAmountCents: 500, maxAmountCents: 10000 };
    expect(() => resolvePlanPrice(plan, 99999)).toThrow(DomainError);
  });

  it('plano fixed sem amountCents definido lança erro (estado inválido, nunca deveria existir)', () => {
    const plan = { priceMode: 'fixed' as const, amountCents: null, minAmountCents: null, maxAmountCents: null };
    expect(() => resolvePlanPrice(plan)).toThrow(DomainError);
  });
});
