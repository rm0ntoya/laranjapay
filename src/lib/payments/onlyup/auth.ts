import { request as httpsRequest } from 'node:https';
import { HttpsProxyAgent } from 'https-proxy-agent';

export interface OnlyUpAuthConfig {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  pfxB64: string;
  pfxPass: string;
  fetchImpl?: typeof fetch;
  /**
   * accounts.onlyup.com.br e secureapi.onlyup-prod.onz.software resolvem pro mesmo servidor
   * (mesmo IP), mas só o segundo é confiável no handshake mTLS com nosso certificado — só que
   * o roteamento das rotas documentadas exige o header Host do primeiro. Sem essa gambiarra
   * (confirmada testando manualmente), o token de accounts nunca é emitido.
   */
  hostHeaderOverride?: string;
  /** API de accounts tem whitelist de IP — precisa sair por um IP fixo (Fixie) em produção. */
  proxyUrl?: string;
}

interface TokenCache {
  token: string;
  expiresAt: number;
}

export interface OnlyUpAuth {
  getToken(): Promise<string>;
}

export function createOnlyUpAuth(cfg: OnlyUpAuthConfig): OnlyUpAuth {
  let cache: TokenCache | null = null;

  function makeProxyFetch(): typeof fetch {
    const pfxBuf = cfg.pfxB64 ? Buffer.from(cfg.pfxB64, 'base64') : undefined;
    // Cert do cliente vai nas opções da REQUEST (handshake com o destino final através do
    // túnel), nunca no construtor do agent (que só autentica a conexão até o proxy).
    const agent = cfg.proxyUrl ? new HttpsProxyAgent(cfg.proxyUrl) : undefined;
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
              ...(cfg.hostHeaderOverride ? { host: cfg.hostHeaderOverride } : {}),
              'content-length': Buffer.byteLength(body).toString(),
            },
            ...(agent ? { agent } : {}),
            ...(pfxBuf ? { pfx: pfxBuf, passphrase: cfg.pfxPass } : {}),
            rejectUnauthorized: false,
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

      const body = JSON.stringify({
        grant_type: 'client_credentials',
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
      });

      const res = await doFetch(cfg.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`onlyup: token falhou (${res.status}): ${text.slice(0, 200)}`);
      }

      const json = (await res.json()) as { access_token: string; expires_in: number };
      cache = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
      return cache.token;
    },
  };
}
