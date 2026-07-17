import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mocka o crédito no ledger — este teste cobre o CONTRATO do handler (sempre-200, isolamento
// por entrada, parse). A idempotência real de crédito é provada em efi-pix-key-credit.test.ts
// contra Postgres de verdade.
const processMock = vi.fn();
vi.mock('@/services/efi-pix-key-credit', () => ({
  processEfiPixKeyPayment: (...args: unknown[]) => processMock(...args),
}));
vi.mock('@/lib/server/db.server', () => ({ getDb: () => ({}) }));

import { handleEfiWebhook } from './webhook-handler';

const payload = (entries: unknown[]) => JSON.stringify({ pix: entries });
const oneEntry = { endToEndId: 'E1', txid: 't1', chave: 'evp-1', valor: '10.00', horario: '2026-01-01T00:00:00Z', infoPagador: 'x' };

describe('handleEfiWebhook', () => {
  beforeEach(() => { processMock.mockReset(); processMock.mockResolvedValue({ processed: true }); });

  it('processa cada entrada do payload e responde 200', async () => {
    const res = await handleEfiWebhook(payload([oneEntry, { ...oneEntry, endToEndId: 'E2', txid: 't2' }]));
    expect(res.status).toBe(200);
    expect(processMock).toHaveBeenCalledTimes(2);
    // amountCents convertido de "10.00" -> 1000 centavos
    expect(processMock.mock.calls[0][1]).toMatchObject({ endToEndId: 'E1', amountCents: 1000, chave: 'evp-1' });
  });

  it('corpo inválido / sem pix -> 200 sem processar', async () => {
    expect((await handleEfiWebhook('not json')).status).toBe(200);
    expect((await handleEfiWebhook(JSON.stringify({}))).status).toBe(200);
    expect(processMock).not.toHaveBeenCalled();
  });

  it('erro numa entrada NÃO derruba as demais nem vira não-200', async () => {
    processMock.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({ processed: true });
    const res = await handleEfiWebhook(payload([oneEntry, { ...oneEntry, endToEndId: 'E2', txid: 't2' }]));
    expect(res.status).toBe(200);
    expect(processMock).toHaveBeenCalledTimes(2); // a 2a rodou mesmo com a 1a lançando
  });
});
