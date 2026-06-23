import { describe, it, expect } from 'vitest';
import { toTxView } from '@/adapters/transacao';

const base = {
  id: 'a-1',
  direcao: 'cash_in' as const,
  estado: 'completed' as const,
  valorBaseCents: 18490,
  taxaCents: 0,
  custoGatewayCents: 0,
  liquidoCents: 18490,
  contraparte: 'Mercado São João',
  providerRef: null,
  idempotencyKey: 'idem-1',
  createdAt: new Date('2026-06-15T09:12:00Z'),
};

describe('toTxView', () => {
  it('mapeia entrada concluída', () => {
    const v = toTxView(base as any);
    expect(v).toMatchObject({
      id: 'a-1',
      tipo: 'recebido',
      status: 'concluido',
      valor: 184.9,
      contraparte: 'Mercado São João',
    });
    expect(v.data).toBe('2026-06-15T09:12:00.000Z');
  });

  it('mapeia saída falhada', () => {
    const v = toTxView({ ...base, direcao: 'cash_out', estado: 'failed' } as any);
    expect(v.tipo).toBe('enviado');
    expect(v.status).toBe('falhou');
  });

  it('processing vira pendente', () => {
    expect(toTxView({ ...base, estado: 'processing' } as any).status).toBe('pendente');
  });
});
