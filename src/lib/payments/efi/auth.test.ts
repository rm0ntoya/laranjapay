import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEfiAuth } from './auth';

const mockFetch = vi.fn();

const BASE_CFG = {
  clientId: 'cid', clientSecret: 'csec',
  pfxBase64: '', pfxPassphrase: '',
  sandbox: true,
};

describe('efi auth — token + cache + mTLS/Basic', () => {
  beforeEach(() => { mockFetch.mockReset(); });

  it('busca token via POST /oauth/token com Basic auth e grant_type client_credentials', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ access_token: 'tok-abc', token_type: 'Bearer', expires_in: 3600 }),
    });
    const auth = createEfiAuth({ ...BASE_CFG, fetchImpl: mockFetch as unknown as typeof fetch });
    const token = await auth.getToken();
    expect(token).toBe('tok-abc');

    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toBe('https://pix-h.api.efipay.com.br/oauth/token');
    expect(init.method).toBe('POST');
    expect(init.headers.authorization).toBe(`Basic ${Buffer.from('cid:csec').toString('base64')}`);
    expect(JSON.parse(init.body)).toEqual({ grant_type: 'client_credentials' });
  });

  it('usa a base de PRODUÇÃO quando sandbox=false', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true, status: 200, json: async () => ({ access_token: 't', expires_in: 3600 }),
    });
    const auth = createEfiAuth({ ...BASE_CFG, sandbox: false, fetchImpl: mockFetch as unknown as typeof fetch });
    await auth.getToken();
    expect(String(mockFetch.mock.calls[0][0])).toBe('https://pix.api.efipay.com.br/oauth/token');
  });

  it('reutiliza token cacheado antes do vencimento', async () => {
    mockFetch.mockResolvedValue({
      ok: true, status: 200, json: async () => ({ access_token: 'tok-xyz', expires_in: 3600 }),
    });
    const auth = createEfiAuth({ ...BASE_CFG, fetchImpl: mockFetch as unknown as typeof fetch });
    await auth.getToken();
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it('refresca quando faltam menos de 30s pra expirar', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    mockFetch.mockResolvedValue({
      ok: true, status: 200, json: async () => ({ access_token: 'tok-fresh', expires_in: 300 }),
    });
    const auth = createEfiAuth({ ...BASE_CFG, fetchImpl: mockFetch as unknown as typeof fetch });
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledOnce();
    // expira em 1_000_000 + 300_000 = 1_300_000; a 1_275_000 faltam 25s (< 30s) → refaz
    nowSpy.mockReturnValue(1_275_000);
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    nowSpy.mockRestore();
  });

  it('lança em resposta não-2xx sem vazar credenciais', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false, status: 401,
      text: async () => JSON.stringify({ error: 'invalid_client', error_description: 'Client inválido' }),
    });
    const auth = createEfiAuth({ ...BASE_CFG, fetchImpl: mockFetch as unknown as typeof fetch });
    await expect(auth.getToken()).rejects.toThrow('efi: token falhou (401)');
  });
});
