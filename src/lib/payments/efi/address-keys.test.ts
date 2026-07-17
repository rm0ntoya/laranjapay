import { describe, it, expect, vi } from 'vitest';
import { createEfiAddressKeys } from './address-keys';

function res(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

const CFG = {
  clientId: 'cid', clientSecret: 'csec',
  pfxBase64: '', pfxPassphrase: '',
  sandbox: true,
};

/** fetch mock que responde ao /oauth/token e delega o resto pra `onApi`. */
function makeFetch(onApi: (url: string, init: RequestInit) => ReturnType<typeof res>) {
  return vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/oauth/token')) {
      return Promise.resolve(res(200, { access_token: 'tok', expires_in: 3600 }));
    }
    return Promise.resolve(onApi(u, init ?? {}));
  });
}

describe('efi address-keys client', () => {
  it('create faz POST /v2/gn/evp e registra webhook via PUT /v2/webhook/:chave', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fetchImpl = makeFetch((url, init) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body as string });
      if (url.includes('/v2/gn/evp')) return res(200, { chave: 'abc-123-evp' });
      if (url.includes('/v2/webhook/')) return res(200, {});
      return res(404, {});
    });
    const client = createEfiAddressKeys({
      ...CFG, webhookUrl: 'https://app.example/api/webhook/efi/tok',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const key = await client.create();
    expect(key).toEqual({ key: 'abc-123-evp' });

    // ordem: create ANTES do registro de webhook
    expect(calls[0].url).toContain('/v2/gn/evp');
    expect(calls[0].method).toBe('POST');
    expect(calls[1].url).toContain('/v2/webhook/abc-123-evp');
    expect(calls[1].method).toBe('PUT');
    expect(JSON.parse(calls[1].body!)).toEqual({ webhookUrl: 'https://app.example/api/webhook/efi/tok' });
  });

  it('create sem webhookUrl NÃO chama o PUT de registro', async () => {
    const urls: string[] = [];
    const fetchImpl = makeFetch((url) => {
      urls.push(url);
      if (url.includes('/v2/gn/evp')) return res(200, { chave: 'k1' });
      return res(500, {});
    });
    const client = createEfiAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const key = await client.create();
    expect(key.key).toBe('k1');
    expect(urls.filter((u) => u.includes('/v2/webhook/'))).toHaveLength(0);
  });

  it('create lança se a resposta não trouxer chave', async () => {
    const fetchImpl = makeFetch((url) => (url.includes('/v2/gn/evp') ? res(200, {}) : res(404, {})));
    const client = createEfiAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.create()).rejects.toThrow(/sem chave/);
  });

  it('delete faz DELETE /v2/gn/evp/:chave', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchImpl = makeFetch((url, init) => {
      calls.push({ url, method: init.method ?? 'GET' });
      return res(200, {});
    });
    const client = createEfiAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.delete('abc-123-evp');
    expect(calls[0].url).toContain('/v2/gn/evp/abc-123-evp');
    expect(calls[0].method).toBe('DELETE');
  });

  it('propaga o erro da Efí verbatim (mensagem do corpo) numa chamada que falha', async () => {
    const fetchImpl = makeFetch((url) =>
      url.includes('/v2/gn/evp')
        ? res(400, { nome: 'chave_invalida', mensagem: 'Limite de chaves atingido.' })
        : res(200, {}),
    );
    const client = createEfiAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.create()).rejects.toThrow(/Limite de chaves atingido/);
  });
});
