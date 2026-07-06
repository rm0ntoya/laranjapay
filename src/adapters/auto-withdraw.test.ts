import { describe, it, expect } from 'vitest';
import { toAutoWithdrawView } from './auto-withdraw';
import type { AutoWithdrawalConfig } from '@/db/schema/auto-withdrawal';

function makeCfg(overrides: Partial<AutoWithdrawalConfig> = {}): AutoWithdrawalConfig {
  return {
    userId: 'user-1',
    enabled: true,
    thresholdCents: 10000,
    pixKey: 'joao@email.com',
    pixKeyType: 'email',
    recipientName: 'João Silva',
    recipientDocument: null,
    lastRunAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('toAutoWithdrawView', () => {
  it('retorna null quando não há config', () => {
    expect(toAutoWithdrawView(null)).toBeNull();
  });

  it('converte thresholdCents para reais e mantém os demais campos', () => {
    const view = toAutoWithdrawView(makeCfg());
    expect(view).toEqual({
      enabled: true,
      thresholdReais: 100,
      pixKey: 'joao@email.com',
      pixKeyType: 'email',
      recipientName: 'João Silva',
      recipientDocument: null,
      lastRunAt: null,
    });
  });

  it('serializa lastRunAt como ISO string quando presente', () => {
    const view = toAutoWithdrawView(makeCfg({ lastRunAt: new Date('2026-07-01T12:30:00.000Z') }));
    expect(view!.lastRunAt).toBe('2026-07-01T12:30:00.000Z');
  });

  it('preserva enabled: false (config inativa)', () => {
    const view = toAutoWithdrawView(makeCfg({ enabled: false }));
    expect(view!.enabled).toBe(false);
  });
});
