import { describe, it, expect } from 'vitest';
import { getBestPractices } from './best-practices';

describe('best practices', () => {
  it('cobre idempotência, logging, webhook e assincronia', () => {
    const bp = getBestPractices();
    expect(bp).toContain('external_id');
    expect(bp).toContain('DUPLICATE_EXTERNAL_ID');
    expect(bp.toLowerCase()).toContain('nunca logar');
    expect(bp.toLowerCase()).toContain('webhook');
    expect(bp).toContain('202');
    expect(bp).toContain('centavos');
  });

  it('explica como escolher a carteira (onlyup vs ggpix), saldos e fees separados', () => {
    const bp = getBestPractices();
    expect(bp).toContain('Escolhendo a carteira');
    expect(bp).toContain('onlyup');
    expect(bp).toContain('ggpix');
    expect(bp).toContain('PIX Principal');
    expect(bp).toContain('PIX Plus');
    expect(bp).toContain('INSUFFICIENT_FUNDS');
    expect(bp.toLowerCase()).toContain('separad');
  });
});
