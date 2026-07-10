import { describe, it, expect, vi } from 'vitest';
import { createRealAsaas } from './real';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const CFG = { baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'k' };

describe('asaas adapter (real)', () => {
  it('cashIn cria payment e busca pixQrCode (2 chamadas)', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { id: 'pay_1', status: 'PENDING' }))
      .mockResolvedValueOnce(jsonResponse(200, { payload: '00020126copiaecola', encodedImage: 'b64' }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });

    const r = await asaas.cashIn({
      amountCents: 12345,
      externalId: 'cob-1',
      description: 'Cobrança LaranjaPay',
      payer: { name: 'ignorado', document: '0' },
      asaasCustomerId: 'cus_1',
    });

    expect(r).toEqual({ providerRef: 'pay_1', copyPaste: '00020126copiaecola', gatewayFeeCents: null });
    const createBody = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(createBody.customer).toBe('cus_1');
    expect(createBody.billingType).toBe('PIX');
    expect(createBody.value).toBe(123.45);
    expect(createBody.externalReference).toBe('cob-1');
    expect(createBody.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String(fetchImpl.mock.calls[1][0])).toContain('/payments/pay_1/pixQrCode');
  });

  it('cashIn sem asaasCustomerId lança', async () => {
    const asaas = createRealAsaas({ ...CFG, fetchImpl: vi.fn() as unknown as typeof fetch });
    await expect(
      asaas.cashIn({ amountCents: 100, externalId: 'x', description: 'd', payer: { name: 'a', document: 'b' } }),
    ).rejects.toThrow(/asaasCustomerId/);
  });

  it('cashOut cria transfer PIX', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse(200, { id: 'tra_1', status: 'PENDING' }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await asaas.cashOut({
      amountCents: 5000,
      externalId: 'tx-1',
      pixKey: 'f@x.com',
      pixKeyType: 'EMAIL',
    });
    expect(r).toEqual({ providerRef: 'tra_1', status: 'pending' });
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body).toMatchObject({
      operationType: 'PIX',
      pixAddressKey: 'f@x.com',
      pixAddressKeyType: 'EMAIL',
      value: 50,
      externalReference: 'tx-1',
    });
  });

  it('cashOut COPIAECOLA lança não suportado', async () => {
    const asaas = createRealAsaas({ ...CFG, fetchImpl: vi.fn() as unknown as typeof fetch });
    await expect(
      asaas.cashOut({ amountCents: 100, externalId: 'x', pixKey: '000201...', pixKeyType: 'COPIAECOLA' }),
    ).rejects.toThrow(/copia-e-cola/);
  });

  it('getBalance converte reais para centavos', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse(200, { balance: 1234.56 }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(await asaas.getBalance()).toEqual({ availableCents: 123456 });
  });

  it('decode mapeia campos (formato real: receiver aninhado)', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, {
        payload: '000201...',
        value: 10.5,
        pixKey: 'k@x.com',
        receiver: { name: 'Loja X', ispbName: 'Banco Exemplo', ispb: '00000000' },
      }),
    );
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const d = await asaas.decode('000201...');
    expect(d.beneficiaryName).toBe('Loja X');
    expect(d.institution).toBe('Banco Exemplo');
    expect(d.amountCents).toBe(1050);
    expect(d.pixKey).toBe('k@x.com');
    expect(d.city).toBeNull(); // Asaas não retorna cidade no decode — null é a resposta correta
  });

  it('getTransaction por prefixo: pay_ consulta /payments, tra_ consulta /transfers', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { id: 'pay_1', status: 'RECEIVED', value: 10, netValue: 9.5 }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'tra_1', status: 'DONE', value: 20 }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });

    const pIn = await asaas.getTransaction('pay_1');
    expect(pIn.type).toBe('PIX_IN');
    expect(pIn.status).toBe('paid');
    expect(pIn.amountCents).toBe(1000);
    expect(pIn.netAmountCents).toBe(950);

    const pOut = await asaas.getTransaction('tra_1');
    expect(pOut.type).toBe('PIX_OUT');
    expect(pOut.status).toBe('paid');
    expect(String(fetchImpl.mock.calls[1][0])).toContain('/transfers/tra_1');
  });

  it('erro Asaas em cashIn propaga com description legível', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      jsonResponse(400, { errors: [{ code: 'invalid_customer', description: 'Cliente inválido.' }] }),
    );
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(
      asaas.cashIn({
        amountCents: 100, externalId: 'x', description: 'd',
        payer: { name: 'a', document: 'b' }, asaasCustomerId: 'cus_bad',
      }),
    ).rejects.toThrow(/Cliente inválido/);
  });
});
