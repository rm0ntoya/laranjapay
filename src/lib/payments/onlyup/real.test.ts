import { describe, it, expect, vi } from 'vitest';
import { createRealOnlyUp } from './real';

function makeMockAuth(token = 'test-token') {
  return { getToken: vi.fn().mockResolvedValue(token) };
}

function makeMockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

describe('createRealOnlyUp.cashIn', () => {
  it('cria QR e retorna providerRef in:{txid} + copyPaste', async () => {
    const fetchImpl = makeMockFetch(201, {
      txid: 'txid-abc',
      pixCopiaECola: '00020126...',
    });
    const pix = createRealOnlyUp({
      pixBaseUrl: 'https://api.pix.onlyup.com.br',
      accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
      pixKey: 'merchant@pix.com',
      auth: makeMockAuth(),
      fetchImpl,
    });

    const result = await pix.cashIn({
      amountCents: 1050,
      externalId: 'ext-1',
      description: 'Test',
      payer: { name: 'João', document: '12345678900' },
    });

    expect(result.providerRef).toBe('in:txid-abc');
    expect(result.copyPaste).toBe('00020126...');
    // verifica que valor foi enviado como decimal BRL
    const call = fetchImpl.mock.calls[0];
    const body = JSON.parse(call[1].body as string);
    expect(body.valor.original).toBe('10.50');
  });
});

describe('createRealOnlyUp.cashOut', () => {
  it('cria transferência e retorna providerRef out:{externalId}', async () => {
    const fetchImpl = makeMockFetch(202, {});
    const pix = createRealOnlyUp({
      pixBaseUrl: 'https://api.pix.onlyup.com.br',
      accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
      pixKey: 'merchant@pix.com',
      auth: makeMockAuth(),
      fetchImpl,
    });

    const result = await pix.cashOut({
      amountCents: 5000,
      externalId: 'ext-2',
      pixKey: '98765432100',
      pixKeyType: 'CPF',
      recipientDocument: '98765432100',
    });

    expect(result.providerRef).toBe('out:ext-2');
    expect(result.status).toBe('pending');
    // verifica x-idempotency-key
    const call = fetchImpl.mock.calls[0];
    expect(call[1].headers['x-idempotency-key']).toBe('ext-2');
  });
});

describe('createRealOnlyUp.getBalance', () => {
  it('converte saldo decimal BRL para centavos', async () => {
    const fetchImpl = makeMockFetch(200, { balance: '1000.50' });
    const pix = createRealOnlyUp({
      pixBaseUrl: 'https://api.pix.onlyup.com.br',
      accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
      pixKey: 'merchant@pix.com',
      auth: makeMockAuth(),
      fetchImpl,
    });

    const result = await pix.getBalance();
    expect(result.availableCents).toBe(100050);
  });
});
