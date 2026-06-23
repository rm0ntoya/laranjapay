import { describe, it, expect, vi } from 'vitest';
import { createRealGgpix, GgpixDuplicateError } from './real';

const cfg = {
  baseUrl: 'https://ggpixapi.com/api/v1',
  apiKey: 'key-abc',
  webhookUrl: 'https://app.example/api/webhook/ggpix/tok',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('createRealGgpix - cashIn', () => {
  it('posts to /pix/in with mapped fields and X-API-Key, maps response', async () => {
    let capturedUrl = '';
    let captured: RequestInit | undefined;
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      captured = init;
      return jsonResponse({ id: 'tx-in-1', status: 'PENDING', amount: 1550, pixCopyPaste: '00020126-copy', fees: { total: 99, netAmount: 1451 } }, 201);
    });
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.cashIn({
      amountCents: 1550,
      externalId: 'cob-1',
      description: 'pedido #1',
      payer: { name: 'Fulano', document: '12345678900', email: 'f@x.com' },
    });

    expect(capturedUrl).toBe(`${cfg.baseUrl}/pix/in`);
    const headers = captured?.headers as Record<string, string>;
    expect(headers['X-API-Key']).toBe('key-abc');
    const body = JSON.parse(captured?.body as string);
    expect(body).toEqual({
      amountCents: 1550,
      description: 'pedido #1',
      payerName: 'Fulano',
      payerDocument: '12345678900',
      payerEmail: 'f@x.com',
      externalId: 'cob-1',
      webhookUrl: cfg.webhookUrl,
    });
    expect(result).toEqual({ providerRef: 'tx-in-1', copyPaste: '00020126-copy', gatewayFeeCents: 99 });
  });

  it('returns null gatewayFeeCents when fees absent', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ id: 'tx-in-2', status: 'PENDING', pixCopyPaste: 'cp' }, 201));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cashIn({ amountCents: 100, externalId: 'c2', description: 'd', payer: { name: 'N', document: '1' } });
    expect(r.gatewayFeeCents).toBeNull();
  });

  it('throws on non-2xx', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: 'bad' }, 400));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.cashIn({ amountCents: 100, externalId: 'c3', description: 'd', payer: { name: 'N', document: '1' } })).rejects.toThrow(/pix\/in/);
  });
});

describe('createRealGgpix - cashOut', () => {
  it('posts to /pix/out and maps PENDING→pending', async () => {
    let capturedUrl = '';
    let captured: RequestInit | undefined;
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      captured = init;
      return jsonResponse({ id: 'tx-out-1', status: 'PENDING' }, 201);
    });
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cashOut({
      amountCents: 5000,
      externalId: 'out-1',
      pixKey: 'user@pix.com',
      pixKeyType: 'EMAIL',
      recipientDocument: '12345678900',
      description: 'saque',
    });
    expect(capturedUrl).toBe(`${cfg.baseUrl}/pix/out`);
    const body = JSON.parse(captured?.body as string);
    expect(body).toEqual({
      amountCents: 5000,
      pixKey: 'user@pix.com',
      pixKeyType: 'EMAIL',
      externalId: 'out-1',
      recipientDocument: '12345678900',
      description: 'saque',
      webhookUrl: cfg.webhookUrl,
    });
    expect(r).toEqual({ providerRef: 'tx-out-1', status: 'pending' });
  });

  it('maps COMPLETE→paid', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ id: 'tx-out-c', status: 'COMPLETE' }, 201));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cashOut({ amountCents: 100, externalId: 'o', pixKey: 'k', pixKeyType: 'CPF' });
    expect(r).toEqual({ providerRef: 'tx-out-c', status: 'paid' });
  });

  it('maps FAILED status with failureReason', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ id: 'tx-out-f', status: 'FAILED', failureReason: 'chave não encontrada' }, 201));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cashOut({ amountCents: 100, externalId: 'o', pixKey: 'k', pixKeyType: 'CPF' });
    expect(r).toEqual({ providerRef: 'tx-out-f', status: 'failed', failureReason: 'chave não encontrada' });
  });

  it('treats 409 with id in body as idempotent pending', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ id: 'tx-dup-1' }, 409));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cashOut({ amountCents: 100, externalId: 'dup', pixKey: 'k', pixKeyType: 'CPF' });
    expect(r).toEqual({ providerRef: 'tx-dup-1', status: 'pending' });
  });

  it('throws typed GgpixDuplicateError on 409 without id', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: 'duplicate' }, 409));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.cashOut({ amountCents: 100, externalId: 'dup2', pixKey: 'k', pixKeyType: 'CPF' })).rejects.toBeInstanceOf(GgpixDuplicateError);
  });

  it('throws on other non-2xx', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: 'saldo insuficiente' }, 400));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.cashOut({ amountCents: 100, externalId: 'o', pixKey: 'k', pixKeyType: 'CPF' })).rejects.toThrow(/pix\/out/);
  });
});

describe('createRealGgpix - getBalance', () => {
  it('GET /balance maps balance→availableCents', async () => {
    let capturedUrl = '';
    let method = '';
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      method = (init?.method as string) ?? '';
      return jsonResponse({ balance: 123456 });
    });
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.getBalance();
    expect(capturedUrl).toBe(`${cfg.baseUrl}/balance`);
    expect(method).toBe('GET');
    expect(r).toEqual({ availableCents: 123456 });
  });
});

describe('createRealGgpix - decode', () => {
  it('POST /pix/decode with payload, amount in cents', async () => {
    let captured: RequestInit | undefined;
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      captured = init;
      return jsonResponse({ beneficiaryName: 'Loja X', city: 'SAO PAULO', amountCents: 2500, pixKey: 'loja@x.com', institution: 'Banco Y' });
    });
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.decode('00020126-payload');
    expect(JSON.parse(captured?.body as string)).toEqual({ payload: '00020126-payload' });
    expect(r).toEqual({ beneficiaryName: 'Loja X', city: 'SAO PAULO', amountCents: 2500, pixKey: 'loja@x.com', institution: 'Banco Y' });
  });

  it('returns null amountCents for dynamic pix', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ beneficiaryName: 'Loja', city: null, pixKey: null, institution: null }));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.decode('cp');
    expect(r.amountCents).toBeNull();
  });
});

describe('createRealGgpix - getTransaction', () => {
  it('GET /transactions/:id maps PIX_IN with payer→counterparty', async () => {
    let capturedUrl = '';
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return jsonResponse({
        id: 'tx-9',
        type: 'PIX_IN',
        status: 'COMPLETE',
        amount: 10000,
        gatewayFee: 99,
        netAmount: 9901,
        endToEndId: 'E123',
        paidAt: '2026-06-22T10:00:00Z',
        payer: { name: 'Pagador', document: '111', bankName: 'Banco A' },
      });
    });
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.getTransaction('tx-9');
    expect(capturedUrl).toBe(`${cfg.baseUrl}/transactions/tx-9`);
    expect(r).toEqual({
      providerRef: 'tx-9',
      type: 'PIX_IN',
      status: 'paid',
      amountCents: 10000,
      gatewayFeeCents: 99,
      netAmountCents: 9901,
      endToEndId: 'E123',
      paidAt: '2026-06-22T10:00:00Z',
      counterparty: { name: 'Pagador', document: '111', bankName: 'Banco A' },
    });
  });

  it('maps PIX_OUT with recipient→counterparty', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ id: 'tx-out', type: 'PIX_OUT', status: 'PENDING', amount: 500, recipient: { name: 'Dest', document: '222', bankName: 'Banco B' } }),
    );
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.getTransaction('tx-out');
    expect(r.type).toBe('PIX_OUT');
    expect(r.counterparty).toEqual({ name: 'Dest', document: '222', bankName: 'Banco B' });
    expect(r.gatewayFeeCents).toBeNull();
  });
});

describe('createRealGgpix - cryptoWithdraw', () => {
  it('POST /crypto/withdraw with mapped body and response', async () => {
    let capturedUrl = '';
    let captured: RequestInit | undefined;
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      captured = init;
      return jsonResponse({ id: 'cw-1', status: 'PENDING', estimatedUSDT: 18.5 }, 201);
    });
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cryptoWithdraw({ amountBRLCents: 10000, externalId: 'cw-ext-1', walletId: 'w1' });
    expect(capturedUrl).toBe(`${cfg.baseUrl}/crypto/withdraw`);
    expect(JSON.parse(captured?.body as string)).toEqual({
      amountBRLCents: 10000,
      externalId: 'cw-ext-1',
      walletId: 'w1',
      webhookUrl: cfg.webhookUrl,
    });
    expect(r).toEqual({ providerRef: 'cw-1', status: 'pending', estimatedUSDT: 18.5 });
  });

  it('treats 409 with id as idempotent', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ id: 'cw-dup', estimatedUSDT: 5 }, 409));
    const client = createRealGgpix({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.cryptoWithdraw({ amountBRLCents: 100, externalId: 'd', walletAddress: '0xabc' });
    expect(r).toEqual({ providerRef: 'cw-dup', status: 'pending', estimatedUSDT: 5 });
  });
});
