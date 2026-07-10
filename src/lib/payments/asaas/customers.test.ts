import { describe, it, expect, vi } from 'vitest';
import { createAsaasCustomers } from './customers';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const CFG = { baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'test-key' };

describe('asaas customers client', () => {
  it('create envia POST /customers com groupName, notificationDisabled e retorna id', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'cus_123' }));
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });

    const id = await client.create(
      { name: 'Fulano', cpfCnpj: '12345678909', email: 'f@x.com', phone: '47999999999' },
      'rmontoya',
      'ext-1',
    );

    expect(id).toBe('cus_123');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://api-sandbox.asaas.com/v3/customers');
    expect(init.method).toBe('POST');
    expect(init.headers['access_token']).toBe('test-key');
    const body = JSON.parse(init.body);
    expect(body).toEqual({
      name: 'Fulano',
      cpfCnpj: '12345678909',
      email: 'f@x.com',
      mobilePhone: '47999999999',
      groupName: 'rmontoya',
      externalReference: 'ext-1',
      notificationDisabled: true,
    });
  });

  it('create omite campos opcionais ausentes', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'cus_9' }));
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.create({ name: 'Fulano', cpfCnpj: '12345678909' }, 'ClienteLaranjaPay');
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('email');
    expect(body).not.toHaveProperty('mobilePhone');
    expect(body).not.toHaveProperty('externalReference');
  });

  it('find retorna primeiro customer não-deletado', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        data: [
          { id: 'cus_del', deleted: true },
          { id: 'cus_ok', deleted: false },
        ],
      }),
    );
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const id = await client.find({ cpfCnpj: '12345678909', groupName: 'rmontoya' });
    expect(id).toBe('cus_ok');
    const url = String(fetchImpl.mock.calls[0][0]);
    expect(url).toContain('/customers?');
    expect(url).toContain('cpfCnpj=12345678909');
    expect(url).toContain('groupName=rmontoya');
  });

  it('find retorna null quando lista vazia', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { data: [] }));
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(await client.find({ externalReference: 'user-1' })).toBeNull();
  });

  it('erro da Asaas vira Error com a description', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(400, { errors: [{ code: 'invalid_cpfCnpj', description: 'CPF inválido.' }] }),
    );
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.create({ name: 'X', cpfCnpj: '1' }, 'g')).rejects.toThrow(/CPF inválido/);
  });
});
