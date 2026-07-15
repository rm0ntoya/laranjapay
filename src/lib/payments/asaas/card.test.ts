import { describe, it, expect, vi } from 'vitest';
import { createAsaasCard, type AsaasCardChargeInput } from './card';

function mockHttp(status: number, responseBody: unknown) {
  const calls: Array<{ method: string; url: string; body?: string }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? 'GET', url: String(url), body: init?.body as string | undefined });
    return new Response(JSON.stringify(responseBody), { status, headers: { 'content-type': 'application/json' } });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const cfg = (fetchImpl: typeof fetch) => ({ baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'k', fetchImpl });

const baseInput = (over?: Partial<AsaasCardChargeInput>): AsaasCardChargeInput => ({
  asaasCustomerId: 'cus_1',
  valueReais: 100,
  externalReference: 'card:abc',
  description: 'Pedido',
  installmentCount: 1,
  remoteIp: '187.1.2.3',
  creditCard: {
    holderName: 'FULANO SILVA',
    number: '5162306219378829',
    expiryMonth: '05',
    expiryYear: '2030',
    ccv: '318',
  },
  holderInfo: {
    name: 'Fulano Silva',
    email: 'fulano@example.com',
    cpfCnpj: '24971563792',
    postalCode: '89223005',
    addressNumber: '277',
    phone: '47999999999',
  },
  ...over,
});

describe('createAsaasCard.charge', () => {
  it('200 → ok:true com paymentId/status/brand/last4/netValue', async () => {
    const { fetchImpl, calls } = mockHttp(200, {
      id: 'pay_card_1',
      status: 'CONFIRMED',
      netValue: 97.51,
      creditCard: { creditCardBrand: 'MASTERCARD', creditCardNumber: '8829' },
    });
    const client = createAsaasCard(cfg(fetchImpl));
    const r = await client.charge(baseInput());
    expect(r).toEqual({
      ok: true,
      paymentId: 'pay_card_1',
      status: 'CONFIRMED',
      brand: 'MASTERCARD',
      last4: '8829',
      netValueReais: 97.51,
    });
    const body = JSON.parse(calls[0].body!);
    expect(body.billingType).toBe('CREDIT_CARD');
    expect(body.customer).toBe('cus_1');
    expect(body.externalReference).toBe('card:abc');
    expect(body.remoteIp).toBe('187.1.2.3');
    expect(body.creditCard).toEqual(baseInput().creditCard);
    expect(body.creditCardHolderInfo).toMatchObject(baseInput().holderInfo);
  });

  it('400 (recusa da adquirente) → ok:false com refusedReason, sem lançar', async () => {
    const { fetchImpl } = mockHttp(400, {
      errors: [{ code: 'invalid_creditCard', description: 'Transação não autorizada pela operadora do cartão.' }],
    });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const client = createAsaasCard(cfg(fetchImpl));
      const r = await client.charge(baseInput());
      expect(r).toEqual({ ok: false, refusedReason: 'Transação não autorizada pela operadora do cartão.' });
    } finally {
      spy.mockRestore();
    }
  });

  it('500 → lança (erro de sistema, não recusa)', async () => {
    const { fetchImpl } = mockHttp(500, { errors: [{ description: 'internal error' }] });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const client = createAsaasCard(cfg(fetchImpl));
      await expect(client.charge(baseInput())).rejects.toThrow(/500/);
    } finally {
      spy.mockRestore();
    }
  });

  it('parcelado (installmentCount > 1) envia installmentCount + totalValue, sem value', async () => {
    const { fetchImpl, calls } = mockHttp(200, { id: 'pay_card_2', status: 'CONFIRMED' });
    const client = createAsaasCard(cfg(fetchImpl));
    await client.charge(baseInput({ installmentCount: 6, valueReais: 600 }));
    const body = JSON.parse(calls[0].body!);
    expect(body.installmentCount).toBe(6);
    expect(body.totalValue).toBe(600);
    expect(body).not.toHaveProperty('value');
  });

  it('à vista (installmentCount = 1) envia value, sem installmentCount/totalValue', async () => {
    const { fetchImpl, calls } = mockHttp(200, { id: 'pay_card_3', status: 'CONFIRMED' });
    const client = createAsaasCard(cfg(fetchImpl));
    await client.charge(baseInput({ installmentCount: 1, valueReais: 100 }));
    const body = JSON.parse(calls[0].body!);
    expect(body.value).toBe(100);
    expect(body).not.toHaveProperty('installmentCount');
    expect(body).not.toHaveProperty('totalValue');
  });

  it('resposta sem creditCard/netValue → brand/last4/netValueReais nulos', async () => {
    const { fetchImpl } = mockHttp(200, { id: 'pay_card_4', status: 'PENDING' });
    const client = createAsaasCard(cfg(fetchImpl));
    const r = await client.charge(baseInput());
    expect(r).toEqual({
      ok: true,
      paymentId: 'pay_card_4',
      status: 'PENDING',
      brand: null,
      last4: null,
      netValueReais: null,
    });
  });
});
