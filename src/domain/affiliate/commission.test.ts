import { describe, it, expect } from 'vitest';
import { calcularComissao } from './commission';

describe('calcularComissao', () => {
  it('20% sobre margem de R$1,00 = R$0,20', () => {
    // R$100 transação, cliente 4,5% = 450, fornecedor 3,5% = 350, margem = 100, rate 2000bps
    expect(calcularComissao({ clientFeeCents: 450, supplierCostCents: 350, commissionRateBps: 2000 }))
      .toEqual({ marginCents: 100, commissionCents: 20 });
  });
  it('margem zero/negativa não gera comissão', () => {
    expect(calcularComissao({ clientFeeCents: 350, supplierCostCents: 350, commissionRateBps: 2000 }))
      .toEqual({ marginCents: 0, commissionCents: 0 });
    expect(calcularComissao({ clientFeeCents: 300, supplierCostCents: 350, commissionRateBps: 2000 }).commissionCents).toBe(0);
  });
  it('arredonda para baixo (favorece a casa)', () => {
    // margem 99, 20% = 19.8 → 19
    expect(calcularComissao({ clientFeeCents: 449, supplierCostCents: 350, commissionRateBps: 2000 }).commissionCents).toBe(19);
  });
});
