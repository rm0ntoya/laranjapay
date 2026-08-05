// @vitest-environment node
import {describe, it, expect} from 'vitest';
import {calcTaxa} from '../fee';
import {formatBRL} from '../../../lib/format';

describe('calcTaxa', () => {
  it('bate com a fórmula do produto para R$ 97,00', () => {
    const {taxaCents, recebeCents} = calcTaxa(9700);
    expect(taxaCents).toBe(1940);
    expect(recebeCents).toBe(7760);
  });

  it('os números exibidos no vídeo são exatamente estes', () => {
    const {recebeCents} = calcTaxa(9700);
    expect(formatBRL(9700 / 100)).toMatch(/R\$\s?97,00/);
    expect(formatBRL(recebeCents / 100)).toMatch(/R\$\s?77,60/);
  });

  it('arredonda a taxa pra cima, como o produto', () => {
    expect(calcTaxa(999).taxaCents).toBe(200); // ceil(999*2000/10000) = ceil(199.8)
  });

  it('valor zero é um smoke test de entrada (não exercita o clamp: 0-0=0 já é 0)', () => {
    expect(calcTaxa(0).recebeCents).toBe(0);
  });

  it('taxa maior que o valor: o clamp (Math.max) impede recebido negativo', () => {
    // taxaCents = ceil(100*20000/10000) = 200 > valorCents(100). Sem o
    // Math.max(..., 0) em fee.ts, recebeCents daria -100.
    expect(calcTaxa(100, 20000).recebeCents).toBe(0);
  });
});
