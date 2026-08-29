import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { trackServer } from './server';

describe('trackServer', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, status: 204, text: async () => '' });
    process.env.GA4_MEASUREMENT_ID = 'G-TESTE';
    process.env.GA4_API_SECRET = 'segredo';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GA4_MEASUREMENT_ID;
    delete process.env.GA4_API_SECRET;
  });

  it('monta o payload do Measurement Protocol', async () => {
    await trackServer('123.456', {
      name: 'primeira_venda',
      params: { user_id: 'u-1', value: 49.9, currency: 'BRL' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    expect(String(url)).toContain('measurement_id=G-TESTE');
    expect(String(url)).toContain('api_secret=segredo');
    const body = JSON.parse(init.body);
    expect(body.client_id).toBe('123.456');
    expect(body.user_id).toBe('u-1');
    expect(body.events[0].name).toBe('primeira_venda');
    expect(body.events[0].params.value).toBe(49.9);
    expect(body.non_personalized_ads).toBe(true);
  });

  it('não envia sem GA4_API_SECRET', async () => {
    delete process.env.GA4_API_SECRET;
    await trackServer('123.456', {
      name: 'primeira_venda',
      params: { user_id: 'u-1', value: 1, currency: 'BRL' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('não envia sem client_id — o evento seria órfão no GA4', async () => {
    await trackServer(null, {
      name: 'primeira_venda',
      params: { user_id: 'u-1', value: 1, currency: 'BRL' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('não lança quando a rede falha', async () => {
    fetchMock.mockRejectedValue(new Error('rede fora'));
    await expect(
      trackServer('123.456', {
        name: 'primeira_venda',
        params: { user_id: 'u-1', value: 1, currency: 'BRL' },
      }),
    ).resolves.toBeUndefined();
  });

  it('omite user_id em evento que não tem dono', async () => {
    await trackServer('123.456', { name: 'cadastro_iniciado', params: {} });
    const [, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    expect(JSON.parse(init.body).user_id).toBeUndefined();
  });
});
