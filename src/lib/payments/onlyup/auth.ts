import { request as httpsRequest } from 'node:https';

export interface OnlyUpAuthConfig {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  mtlsCert: string;
  mtlsKey: string;
  /** Injetado em testes; em produção usa node:https com MTLS. */
  fetchImpl?: typeof fetch;
}

interface TokenCache {
  token: string;
  expiresAt: number; // ms epoch
}

export interface OnlyUpAuth {
  getToken(): Promise<string>;
}

/**
 * Cria cliente de autenticação OAuth2 para OnlyUp.
 * Token é cacheado em memória e renovado 30s antes do vencimento.
 * MTLS: cert + key PEM passados no agente TLS (obrigatório pela OnlyUp).
 */
export function createOnlyUpAuth(cfg: OnlyUpAuthConfig): OnlyUpAuth {
  let cache: TokenCache | null = null;

  function makeProxyFetch(): typeof fetch {
    return (url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((resolve, reject) => {
        const body = (init?.body as string) ?? '';
        const u = new URL(String(url));
        const req = httpsRequest(
          {
            hostname: u.hostname,
            port: u.port || 443,
            path: u.pathname + u.search,
            method: init?.method ?? 'POST',
            headers: {
              ...(init?.headers as Record<string, string> ?? {}),
              'content-length': Buffer.byteLength(body).toString(),
            },
            ...(cfg.mtlsCert ? { cert: cfg.mtlsCert } : {}),
            ...(cfg.mtlsKey ? { key: cfg.mtlsKey } : {}),
          },
          (res) => {
            let data = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { data += c; });
            res.on('end', () => {
              const status = res.statusCode ?? 0;
              resolve({
                ok: status >= 200 && status < 300,
                status,
                json: async () => JSON.parse(data),
                text: async () => data,
              } as Response);
            });
          },
        );
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
      });
  }

  const doFetch = cfg.fetchImpl ?? makeProxyFetch();

  return {
    async getToken(): Promise<string> {
      if (cache && Date.now() < cache.expiresAt - 30_000) return cache.token;

      const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
      }).toString();

      const res = await doFetch(cfg.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body,
      });

      if (!res.ok) {
        throw new Error(`onlyup: token falhou (${res.status})`);
      }

      const json = (await res.json()) as { access_token: string; expires_in: number };
      cache = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
      return cache.token;
    },
  };
}
