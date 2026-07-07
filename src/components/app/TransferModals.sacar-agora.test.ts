import { describe, it, expect } from 'vitest';
import { buildSacarAgoraPayload } from './TransferModals';
import type { AutoWithdrawView } from '@/adapters/auto-withdraw';

const autoWithdraw: AutoWithdrawView = {
  enabled: true,
  thresholdReais: 100,
  pixKey: 'joao@email.com',
  pixKeyType: 'email',
  recipientName: 'João Silva',
  recipientDocument: null,
  lastRunAt: null,
};

describe('buildSacarAgoraPayload', () => {
  it('monta o payload de criarEnvioFn usando os dados de autoWithdraw + valor digitado', () => {
    const payload = buildSacarAgoraPayload(autoWithdraw, 75.5, '123456', undefined, 'idem-key-1');
    expect(payload).toEqual({
      valorReais: 75.5,
      pixKey: 'joao@email.com',
      pixKeyType: 'email',
      recipientName: 'João Silva',
      securityKey: '123456',
      idempotencyKey: 'idem-key-1',
    });
  });

  it('inclui recipientDocument quando presente na config', () => {
    const payload = buildSacarAgoraPayload(
      { ...autoWithdraw, recipientDocument: '12345678900' },
      50,
      '654321',
      undefined,
      'idem-key-2',
    );
    expect(payload.recipientDocument).toBe('12345678900');
  });

  it('inclui totpToken quando fornecido', () => {
    const payload = buildSacarAgoraPayload(autoWithdraw, 20, '111111', '999999', 'idem-key-3');
    expect(payload.totpToken).toBe('999999');
  });

  it('omite totpToken quando não fornecido', () => {
    const payload = buildSacarAgoraPayload(autoWithdraw, 20, '111111', undefined, 'idem-key-4');
    expect(payload).not.toHaveProperty('totpToken');
  });
});
