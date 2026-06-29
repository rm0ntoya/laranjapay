import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFetch = vi.fn();

describe('getOnlyUpToken', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('busca token e retorna access_token', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ access_token: 'tok-abc', expires_in: 300, token_type: 'Bearer' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'id1', clientSecret: 'sec1',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const token = await auth.getToken();
    expect(token).toBe('tok-abc');
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it('reutiliza token cacheado antes do vencimento', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: 'tok-xyz', expires_in: 300, token_type: 'Bearer' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'id1', clientSecret: 'sec1',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    await auth.getToken();
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledOnce(); // cache hit na segunda chamada
  });

  it('lança em resposta não-2xx', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false, status: 401,
      json: async () => ({ error: 'invalid_client' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'bad', clientSecret: 'bad',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    await expect(auth.getToken()).rejects.toThrow('onlyup: token falhou (401)');
  });
});
