import { describe, it, expect, vi } from 'vitest';
import { createAsaasBoleto } from './boleto';

function mockHttp(responses: Record<string, unknown>) {
  const calls: Array<{ method: string; url: string; body?: string }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? 'GET', url: String(url), body: init?.body as string | undefined });
    const key = `${init?.method ?? 'GET'} ${new URL(String(url)).pathname}`;
    const body = responses[key] ?? {};
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const cfg = (fetchImpl: typeof fetch) => ({ baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'k', fetchImpl });

describe('createAsaasBoleto.create', () => {
  it('monta body BOLETO com externalReference boleto: e campos opcionais só quando informados', async () => {
    const { fetchImpl, calls } = mockHttp({
      'POST /v3/payments': { id: 'pay_1', bankSlipUrl: 'https://x/pdf', invoiceUrl: 'https://x/i', status: 'PENDING' },
    });
    const client = createAsaasBoleto(cfg(fetchImpl));
    const r = await client.create({
      asaasCustomerId: 'cus_1', valueReais: 100, dueDate: '2026-08-01',
      externalReference: 'boleto:abc', description: 'Pedido',
      discount: { value: 10, dueDateLimitDays: 5, type: 'PERCENTAGE' },
      interest: { value: 1 }, fine: { value: 2, type: 'PERCENTAGE' },
    });
    expect(r).toEqual({ paymentId: 'pay_1', bankSlipUrl: 'https://x/pdf', invoiceUrl: 'https://x/i', status: 'PENDING' });
    const body = JSON.parse(calls[0].body!);
    expect(body.billingType).toBe('BOLETO');
    expect(body.customer).toBe('cus_1');
    expect(body.value).toBe(100);
    expect(body.dueDate).toBe('2026-08-01');
    expect(body.externalReference).toBe('boleto:abc');
    expect(body.discount).toEqual({ value: 10, dueDateLimitDays: 5, type: 'PERCENTAGE' });
    expect(body.interest).toEqual({ value: 1 });
    expect(body.fine).toEqual({ value: 2, type: 'PERCENTAGE' });
  });

  it('omite discount/interest/fine/description quando não informados', async () => {
    const { fetchImpl, calls } = mockHttp({ 'POST /v3/payments': { id: 'pay_2', bankSlipUrl: 'u', invoiceUrl: 'i', status: 'PENDING' } });
    const client = createAsaasBoleto(cfg(fetchImpl));
    await client.create({ asaasCustomerId: 'cus_1', valueReais: 50, dueDate: '2026-08-01', externalReference: 'boleto:x' });
    const body = JSON.parse(calls[0].body!);
    expect(body).not.toHaveProperty('discount');
    expect(body).not.toHaveProperty('interest');
    expect(body).not.toHaveProperty('fine');
    expect(body).not.toHaveProperty('description');
  });

  it('lança se resposta não traz id', async () => {
    const { fetchImpl } = mockHttp({ 'POST /v3/payments': { bankSlipUrl: 'u' } });
    const client = createAsaasBoleto(cfg(fetchImpl));
    await expect(client.create({ asaasCustomerId: 'c', valueReais: 10, dueDate: '2026-08-01', externalReference: 'boleto:x' }))
      .rejects.toThrow(/sem id/);
  });
});

describe('createAsaasBoleto.getIdentificationField', () => {
  it('retorna linha digitável, barCode e nossoNumero', async () => {
    const { fetchImpl } = mockHttp({ 'GET /v3/payments/pay_1/identificationField': { identificationField: '00190...', nossoNumero: '654', barCode: '00191...' } });
    const client = createAsaasBoleto(cfg(fetchImpl));
    const r = await client.getIdentificationField('pay_1');
    expect(r).toEqual({ identificationField: '00190...', barCode: '00191...', nossoNumero: '654' });
  });
});

describe('createAsaasBoleto.cancel', () => {
  it('chama DELETE /payments/{id} no caminho feliz (200)', async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${new URL(String(url)).pathname}`);
      return new Response(JSON.stringify({ deleted: true, id: 'pay_1' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const client = createAsaasBoleto(cfg(fetchImpl));
    await client.cancel('pay_1');
    expect(calls).toContain('DELETE /v3/payments/pay_1');
  });

  it('tolera 404 (boleto já removido na Asaas) — resolve sem lançar', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } }),
    ) as unknown as typeof fetch;
    const client = createAsaasBoleto(cfg(fetchImpl));
    await expect(client.cancel('pay_gone')).resolves.toBeUndefined();
  });

  it('re-lança em erros que não são 404 (ex: 500)', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ errors: [{ description: 'boom' }] }), { status: 500, headers: { 'content-type': 'application/json' } }),
    ) as unknown as typeof fetch;
    const client = createAsaasBoleto(cfg(fetchImpl));
    await expect(client.cancel('pay_1')).rejects.toThrow(/500/);
  });
});
