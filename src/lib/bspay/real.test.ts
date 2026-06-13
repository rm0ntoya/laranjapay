import { describe, it, expect, vi } from 'vitest';
import { createRealBspay } from './real';

const cfg = {
  baseUrl: 'https://api.bspay.co/v2',
  clientId: 'client-abc',
  clientSecret: 'secret-xyz',
  postbackUrl: 'https://app.example/api/webhooks/bspay/tok123',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('createRealBspay - token handling', () => {
  it('fetches a token with Basic auth and reuses it across calls', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/oauth/token')) {
        return jsonResponse({ access_token: 'tok-1', expires_in: 3600, token_type: 'Bearer' });
      }
      return jsonResponse({ transactionId: 'tx-1', qrcode: '000201...copy-paste' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.createQrCode({ amountCents: 1500, externalId: 'cob-1', description: 'teste' });
    await client.createQrCode({ amountCents: 2000, externalId: 'cob-2', description: 'teste 2' });

    const tokenCalls = calls.filter((c) => c.url.endsWith('/oauth/token'));
    expect(tokenCalls).toHaveLength(1); // token reutilizado na segunda chamada

    const tokenHeaders = tokenCalls[0].init?.headers as Record<string, string>;
    const expectedAuth = `Basic ${Buffer.from('client-abc:secret-xyz').toString('base64')}`;
    expect(tokenHeaders['Authorization']).toBe(expectedAuth);
  });

  it('refreshes the token after it expires', async () => {
    let tokenCalls = 0;
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) {
        tokenCalls += 1;
        return jsonResponse({ access_token: `tok-${tokenCalls}`, expires_in: 0 }); // expira imediatamente
      }
      return jsonResponse({ transactionId: 'tx-1', qrcode: '000201...copy-paste' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.createQrCode({ amountCents: 1500, externalId: 'cob-1' });
    await client.createQrCode({ amountCents: 1500, externalId: 'cob-2' });

    expect(tokenCalls).toBe(2); // expirou entre as duas chamadas, renovou
  });
});

describe('createRealBspay - createQrCode', () => {
  function clientWith(qrResponseBody: unknown) {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse(qrResponseBody);
    });
    return createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
  }

  it('sends amount in reais (cents/100) and maps qrcode field', async () => {
    let captured: RequestInit | undefined;
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      captured = init;
      return jsonResponse({ transactionId: 'tx-9', qrcode: '000201-copy-paste-9' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.createQrCode({ amountCents: 1550, externalId: 'cob-9', description: 'pedido #9' });

    const body = JSON.parse(captured?.body as string);
    expect(body.amount).toBe('15.50');
    expect(body.external_id).toBe('cob-9');
    expect(body.postbackUrl).toBe(cfg.postbackUrl);
    expect(body.payerQuestion).toBe('pedido #9');
    expect(result).toEqual({ bspayRef: 'tx-9', qrCode: '000201-copy-paste-9', copyPaste: '000201-copy-paste-9' });
  });

  it('falls back to transaction_id / copy_paste field name variants', async () => {
    const client = clientWith({ transaction_id: 'tx-alt', copy_paste: 'copy-alt' });
    const result = await client.createQrCode({ amountCents: 1000, externalId: 'cob-alt' });
    expect(result).toEqual({ bspayRef: 'tx-alt', qrCode: 'copy-alt', copyPaste: 'copy-alt' });
  });

  it('throws when no recognizable QR field is present', async () => {
    const client = clientWith({ transactionId: 'tx-no-qr', status: 'ok' });
    await expect(client.createQrCode({ amountCents: 1000, externalId: 'cob-no-qr' })).rejects.toThrow(/QR/i);
  });
});

describe('createRealBspay - makePayment', () => {
  it('maps PAID status to accepted', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      const body = JSON.parse(init?.body as string);
      expect(body.amount).toBe('100.00');
      expect(body.creditParty).toEqual({ key: 'user@pix.com', keyType: 'EMAIL', name: 'Fulano' });
      return jsonResponse({ transactionId: 'tx-pay-1', status: 'PAID' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 10000, externalId: 'out-1',
      creditParty: { pixKey: 'user@pix.com', pixKeyType: 'EMAIL', name: 'Fulano' },
    });
    expect(result).toEqual({ bspayRef: 'tx-pay-1', status: 'accepted' });
  });

  it('maps non-PAID status to rejected', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse({ transaction_id: 'tx-pay-2', status: 'FAILED' });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 5000, externalId: 'out-2',
      creditParty: { pixKey: '12345678900', pixKeyType: 'CPF', name: 'Ciclano' },
    });
    expect(result).toEqual({ bspayRef: 'tx-pay-2', status: 'rejected' });
  });
});
