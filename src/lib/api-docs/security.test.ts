import { describe, it, expect } from 'vitest';
import { getSecurityGuide } from './security';

describe('security guide', () => {
  it('cobre HMAC, nonce, timestamp e IP whitelist', () => {
    const guide = getSecurityGuide();
    expect(guide).toContain('HMAC-SHA256');
    expect(guide).toContain('X-Nonce');
    expect(guide).toContain('X-Timestamp');
    expect(guide).toContain('±5 min');
    expect(guide).toContain('IP whitelist');
    expect(guide).toContain('X-Signature');
  });

  it('explica a ordem de validação (IP antes da assinatura)', () => {
    const guide = getSecurityGuide();
    const ipIdx = guide.indexOf('IP whitelist');
    const sigIdx = guide.indexOf('Assinatura HMAC');
    expect(ipIdx).toBeGreaterThan(-1);
    expect(sigIdx).toBeGreaterThan(-1);
    expect(ipIdx).toBeLessThan(sigIdx);
  });
});
