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

  it('explica a auth mobile: JWT curto + refresh opaco com rotação', () => {
    const guide = getSecurityGuide();
    expect(guide).toContain('Autenticação mobile');
    expect(guide).toContain('15 minutos');
    expect(guide).toContain('30 dias');
    expect(guide).toContain('REFRESH_INVALID');
    expect(guide.toLowerCase()).toContain('rotaciona');
  });

  it('deixa claro que cashout rejeita o access_token mobile (403 FORBIDDEN)', () => {
    const guide = getSecurityGuide();
    expect(guide).toContain('403 FORBIDDEN');
    const cashoutMobileIdx = guide.lastIndexOf('cashout tem um motivo adicional');
    expect(cashoutMobileIdx).toBeGreaterThan(-1);
  });
});
