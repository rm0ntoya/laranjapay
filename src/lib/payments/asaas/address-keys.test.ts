import { describe, it, expect, vi } from 'vitest';
import { createAsaasAddressKeys } from './address-keys';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const CFG = { baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'test-key' };

describe('asaas address-keys client', () => {
  it('create envia POST /pix/addressKeys type EVP e retorna a chave', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      id: 'a33047b1-fb19', key: 'b6295ee1-f054', type: 'EVP', status: 'ACTIVE',
      canBeDeleted: true, cannotBeDeletedReason: null,
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const key = await client.create();
    expect(key).toEqual({
      id: 'a33047b1-fb19', key: 'b6295ee1-f054', type: 'EVP', status: 'ACTIVE',
      canBeDeleted: true, cannotBeDeletedReason: null,
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://api-sandbox.asaas.com/v3/pix/addressKeys');
    expect(JSON.parse(init.body)).toEqual({ type: 'EVP' });
  });

  it('get consulta por id', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      id: 'k1', key: 'evp1', type: 'EVP', status: 'AWAITING_ACTIVATION', canBeDeleted: false, cannotBeDeletedReason: 'x',
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const key = await client.get('k1');
    expect(key.status).toBe('AWAITING_ACTIVATION');
    expect(String(fetchImpl.mock.calls[0][0])).toContain('/pix/addressKeys/k1');
  });

  it('list retorna array de data', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      data: [{ id: 'k1', key: 'evp1', type: 'EVP', status: 'ACTIVE', canBeDeleted: true, cannotBeDeletedReason: null }],
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const keys = await client.list();
    expect(keys).toHaveLength(1);
    expect(keys[0].id).toBe('k1');
  });

  it('delete chama DELETE e retorna status', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'k1', status: 'AWAITING_DELETION' }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.delete('k1');
    expect(r).toEqual({ status: 'AWAITING_DELETION' });
    expect(fetchImpl.mock.calls[0][1].method).toBe('DELETE');
  });

  it('getPixTransaction consulta /pix/transactions/{id} e mapeia campos', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      id: 'tx1', endToEndIdentifier: 'E0041...', value: 50.0, effectiveDate: '2026-07-10 18:05:02',
      status: 'DONE', type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: 'evp1', chargedFeeValue: 1.99,
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const tx = await client.getPixTransaction('tx1');
    expect(tx).toMatchObject({
      id: 'tx1', endToEndIdentifier: 'E0041...', value: 50.0, status: 'DONE',
      type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: 'evp1', chargedFeeValue: 1.99,
    });
  });

  it('erro da Asaas vira Error com a description', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(400, { errors: [{ code: 'max_pix_key_limit_reached', description: 'Limite de chaves atingido.' }] }),
    );
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.create()).rejects.toThrow(/Limite de chaves/);
  });

  // shape real validado em prod 2026-07-11 (script a.js)
  const DICT_BODY = {
    type: 'CPF', key: '02868612679', ispb: '90400888',
    ispbName: 'BANCO SANTANDER (BRASIL) S.A.',
    financialInstitution: { bank: { code: '033', name: 'Santander' } },
    owner: { name: 'ELIANE CRISTINA PINTO', cpfCnpj: '***.686.126-**' },
  };

  it('lookupExternalKey mapeia owner/banco e monta a query', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, DICT_BODY));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.lookupExternalKey('02868612679', 'CPF');
    expect(String(fetchImpl.mock.calls[0][0])).toBe(
      'https://api-sandbox.asaas.com/v3/pix/addressKeys/external?type=CPF&key=02868612679',
    );
    expect(r).toEqual({
      ownerName: 'ELIANE CRISTINA PINTO', ownerDocument: '***.686.126-**',
      bankName: 'Santander', ispb: '90400888', keyType: 'CPF',
    });
  });

  it('lookupExternalKey retorna null em 404 e propaga outros erros', async () => {
    const fetch404 = vi.fn().mockResolvedValue(jsonResponse(404, { errors: [{ description: 'não encontrada' }] }));
    const client404 = createAsaasAddressKeys({ ...CFG, fetchImpl: fetch404 as unknown as typeof fetch });
    expect(await client404.lookupExternalKey('x@y.com', 'EMAIL')).toBeNull();

    const fetch429 = vi.fn().mockResolvedValue(jsonResponse(429, { errors: [{ description: 'rate' }] }));
    const client429 = createAsaasAddressKeys({ ...CFG, fetchImpl: fetch429 as unknown as typeof fetch });
    await expect(client429.lookupExternalKey('x@y.com', 'EMAIL')).rejects.toThrow(/429/);
  });

  it('getPixTransaction mapeia externalAccount quando presente e null quando ausente', async () => {
    const body = { id: 't1', value: 1, externalAccount: { name: 'FULANO', cpfCnpj: '***.1-**', ispbName: 'NUBANK' } };
    const client = createAsaasAddressKeys({
      ...CFG, fetchImpl: (vi.fn().mockResolvedValue(jsonResponse(200, body))) as unknown as typeof fetch,
    });
    const tx = await client.getPixTransaction('t1');
    expect(tx.externalAccount).toEqual({ name: 'FULANO', cpfCnpj: '***.1-**', ispbName: 'NUBANK' });

    const clientSem = createAsaasAddressKeys({
      ...CFG, fetchImpl: (vi.fn().mockResolvedValue(jsonResponse(200, { id: 't2', value: 1 }))) as unknown as typeof fetch,
    });
    expect((await clientSem.getPixTransaction('t2')).externalAccount).toBeNull();
  });
});
