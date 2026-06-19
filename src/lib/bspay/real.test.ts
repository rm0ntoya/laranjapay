import { describe, it, expect, vi } from 'vitest';
import { createHmac } from 'crypto';
import { createRealBspay } from './real';

const cfg = {
  baseUrl: 'https://api.bspay.co/v2',
  clientId: 'client-abc',
  clientSecret: 'secret-xyz',
  postbackUrl: 'https://app.example/api/webhook/bspay',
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
      return jsonResponse({ data: { transaction_id: 'tx-1', payment_info: { qrcode: '000201...copy-paste' } } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.createQrCode({ amountCents: 1500, externalId: 'cob-1', description: 'teste', payer: { name: 'Fulano', document: '12345678900' } });
    await client.createQrCode({ amountCents: 2000, externalId: 'cob-2', description: 'teste 2', payer: { name: 'Fulano', document: '12345678900' } });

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
      return jsonResponse({ data: { transaction_id: 'tx-1', payment_info: { qrcode: '000201...copy-paste' } } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    await client.createQrCode({ amountCents: 1500, externalId: 'cob-1', payer: { name: 'Fulano', document: '12345678900' } });
    await client.createQrCode({ amountCents: 1500, externalId: 'cob-2', payer: { name: 'Fulano', document: '12345678900' } });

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

  it('posts to /transactions/cashin with amount in reais and maps the response', async () => {
    let captured: RequestInit | undefined;
    let capturedUrl = '';
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      capturedUrl = String(url);
      captured = init;
      return jsonResponse({ data: { transaction_id: 'tx-9', payment_info: { qrcode: '000201-copy-paste-9' } } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.createQrCode({ amountCents: 1550, externalId: 'cob-9', description: 'pedido #9', payer: { name: 'Fulano', document: '12345678900' } });

    expect(capturedUrl).toBe(`${cfg.baseUrl}/transactions/cashin`);
    const body = JSON.parse(captured?.body as string);
    expect(body.amount).toBe(15.5);
    expect(body.currency).toBe('BRL');
    expect(body.external_id).toBe('cob-9');
    expect(body.postback_url).toBe(cfg.postbackUrl);
    expect(body.payer).toEqual({ name: 'Fulano', document: '12345678900' });
    expect(result).toEqual({ bspayRef: 'tx-9', qrCode: '000201-copy-paste-9', copyPaste: '000201-copy-paste-9' });
  });

  it('throws when no recognizable QR field is present', async () => {
    const client = clientWith({ data: { transaction_id: 'tx-no-qr', status: 'pending' } });
    await expect(client.createQrCode({ amountCents: 1000, externalId: 'cob-no-qr', payer: { name: 'Fulano', document: '12345678900' } })).rejects.toThrow(/QR/i);
  });

  it('throws on non-2xx response', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse({ success: false, error: { code: 'BAD' } }, 400);
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.createQrCode({ amountCents: 1000, externalId: 'cob-x', payer: { name: 'Fulano', document: '12345678900' } })).rejects.toThrow(/cashin/);
  });
});

describe('createRealBspay - getBalance', () => {
  it('getBalance extrai o saldo BRL e converte para centavos', async () => {
    const fetchImpl = (async (url: string) => {
      if (String(url).includes('/oauth/token')) {
        return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { balances: [
        { currency: 'USDT', available: 10, blocked: 0, pending: 0, total: 10 },
        { currency: 'BRL', available: 1234.56, blocked: 7.0, pending: 1.0, total: 1242.56 },
      ] } }), { status: 200 });
    }) as unknown as typeof fetch;

    const client = createRealBspay({
      baseUrl: 'https://api.test/v2', clientId: 'id', clientSecret: 'secret',
      postbackUrl: 'https://app/webhook', fetchImpl,
    });
    const bal = await client.getBalance();
    expect(bal).toEqual({ availableCents: 123456, blockedCents: 700, pendingCents: 100, totalCents: 124256 });
  });
});

describe('createRealBspay - makePayment (cashout)', () => {
  it('signs the request with HMAC headers and maps a 202/pending response', async () => {
    let captured: RequestInit | undefined;
    let capturedUrl = '';
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      capturedUrl = String(url);
      captured = init;
      return jsonResponse({ data: { transaction_id: 'tx-pay-1', status: 'pending' } }, 202);
    });
    const client = createRealBspay({ ...cfg, cashoutSigningKey: 'signing-key', fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 10000, externalId: 'out-1',
      creditParty: { pixKey: 'user@pix.com', pixKeyType: 'email', name: 'Fulano' },
    });

    expect(capturedUrl).toBe(`${cfg.baseUrl}/transactions/cashout`);
    const headers = captured?.headers as Record<string, string>;
    const rawBody = captured?.body as string;
    const body = JSON.parse(rawBody);
    expect(body).toEqual({ external_id: 'out-1', amount: 100, currency: 'BRL', key: 'user@pix.com', key_type: 'email', name: 'Fulano' });

    const timestamp = headers['X-Timestamp'];
    const nonce = headers['X-Nonce'];
    expect(timestamp).toBeTruthy();
    expect(nonce).toBeTruthy();
    const expectedSig = createHmac('sha256', 'signing-key').update(`${timestamp}.${nonce}.${rawBody}`).digest('hex');
    expect(headers['X-Signature']).toBe(expectedSig);

    expect(result).toEqual({ bspayRef: 'tx-pay-1', status: 'pending' });
  });

  it('maps a confirmed status to accepted', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse({ data: { transaction_id: 'tx-pay-2', status: 'confirmed' } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 5000, externalId: 'out-2',
      creditParty: { pixKey: '12345678900', pixKeyType: 'cpf', name: 'Ciclano' },
    });
    expect(result).toEqual({ bspayRef: 'tx-pay-2', status: 'accepted' });
  });

  it('maps a failed status to rejected', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse({ data: { transaction_id: 'tx-pay-3', status: 'failed' } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await client.makePayment({
      amountCents: 5000, externalId: 'out-3',
      creditParty: { pixKey: '12345678900', pixKeyType: 'cpf', name: 'Ciclano' },
    });
    expect(result).toEqual({ bspayRef: 'tx-pay-3', status: 'rejected' });
  });

  it('throws on a non-202/200 response', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok-1', expires_in: 3600 });
      return jsonResponse({ success: false }, 401);
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.makePayment({
      amountCents: 5000, externalId: 'out-4',
      creditParty: { pixKey: '12345678900', pixKeyType: 'cpf', name: 'Ciclano' },
    })).rejects.toThrow(/cashout/);
  });
});

describe('createRealBspay - cripto', () => {
  it('sendCrypto assina com HMAC quando cashoutSigningKey presente', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok', expires_in: 3600 });
      return jsonResponse({ data: { transaction_id: 'tx1', status: 'pending' } });
    });
    const client = createRealBspay({ ...cfg, cashoutSigningKey: 'signkey', fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.sendCrypto({ asset: 'USDT', network: 'tron', address: 'Tdest', amount: '10', externalId: 'ext1' });
    expect(r.bspayRef).toBe('tx1');
    expect(r.status).toBe('pending');
    const sendCall = calls.find((c) => c.url.endsWith('/transactions/cashout'))!;
    const headers = sendCall.init?.headers as Record<string, string>;
    expect(headers['X-Signature']).toBeTruthy();
    expect(headers['X-Timestamp']).toBeTruthy();
    expect(headers['X-Nonce']).toBeTruthy();
  });

  it('simulateConversion faz POST em /conversions/simulate e parseia campos', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok', expires_in: 3600 });
      return jsonResponse({ data: { from_amount: '10', to_amount: '52', rate: '5.2', spread: '0.01', fee: '0.5', expires_at: '2026-06-17T00:00:30Z' } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.simulateConversion({ base: 'USDT', dest: 'BRL', amount: '10' });
    expect(r.toAmount).toBe('52');
    expect(r.rate).toBe('5.2');
    expect(r.expiresAt).toBe('2026-06-17T00:00:30Z');
  });

  it('createCryptoDeposit retorna endereço de depósito', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok', expires_in: 3600 });
      return jsonResponse({ data: { transaction_id: 'dep1', deposit_address: 'Taddr123', expires_at: null } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.createCryptoDeposit({ asset: 'USDT', network: 'tron', externalId: 'e1' });
    expect(r.bspayRef).toBe('dep1');
    expect(r.depositAddress).toBe('Taddr123');
  });
});

describe('createRealBspay - cripto cobrança (amount)', () => {
  it('inclui amount no corpo do cashin quando fornecido', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith('/oauth/token')) return jsonResponse({ access_token: 'tok', expires_in: 3600 });
      return jsonResponse({ data: { transaction_id: 'dep1', deposit_address: 'Taddr', expires_at: null } });
    });
    const client = createRealBspay({ ...cfg, fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.createCryptoDeposit({ asset: 'BTC', network: 'bitcoin', externalId: 'e1', amount: '0.001' });
    const cashinCall = calls.find((c) => c.url.endsWith('/transactions/cashin'))!;
    const body = JSON.parse((cashinCall.init as any).body);
    expect(body.amount).toBe('0.001');
    expect(body.currency).toBe('BTC');
    expect(body.chain).toBe('bitcoin');
  });
});
