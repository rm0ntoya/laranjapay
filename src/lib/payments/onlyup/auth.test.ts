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

  it('refresca token quando faltam menos de 30s para expirar', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);

    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: 'tok-fresh', expires_in: 300, token_type: 'Bearer' }),
    });

    const { createOnlyUpAuth } = await import('./auth');
    const auth = createOnlyUpAuth({
      clientId: 'id1', clientSecret: 'sec1',
      tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
      mtlsCert: '', mtlsKey: '',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    // Prime cache at t=1_000_000; token expires at t=1_000_000 + 300_000 = 1_300_000
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledOnce();

    // Advance to t=1_275_000 — only 25s before expiry (within 30s window → should refresh)
    nowSpy.mockReturnValue(1_275_000);
    await auth.getToken();
    expect(mockFetch).toHaveBeenCalledTimes(2);

    nowSpy.mockRestore();
  });
});
