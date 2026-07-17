import { createMtlsFetch } from './mtls';
import { efiBaseUrl, type EfiConfig } from './config';

interface TokenCache {
  token: string;
  expiresAt: number;
}

export interface EfiAuth {
  getToken(): Promise<string>;
}

/**
 * OAuth da Efí: POST /oauth/token com HTTP Basic (base64 client_id:client_secret) E o
 * certificado de cliente mTLS ("obrigatório em todas as requisições", incl. esta). Corpo
 * {"grant_type":"client_credentials"}. Resposta {access_token, expires_in, ...}.
 *
 * Cache de token respeitando expires_in, com margem de 30s (igual ao onlyup/auth.ts) pra
 * não usar um token à beira de expirar numa cadeia de chamadas.
 */
export function createEfiAuth(cfg: EfiConfig): EfiAuth {
  let cache: TokenCache | null = null;
  const doFetch = cfg.fetchImpl ?? createMtlsFetch(cfg.pfxBase64, cfg.pfxPassphrase ?? '');
  const baseUrl = efiBaseUrl(cfg.sandbox);

  return {
    async getToken(): Promise<string> {
      if (cache && Date.now() < cache.expiresAt - 30_000) return cache.token;

      const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
      const res = await doFetch(`${baseUrl}/oauth/token`, {
        method: 'POST',
        headers: {
          authorization: `Basic ${basic}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ grant_type: 'client_credentials' }),
      });

      if (!res.ok) {
        // NUNCA logar/embutir o Basic header nem o secret. O corpo de erro da Efí não
        // ecoa credenciais, então propagá-lo truncado é seguro e ajuda no diagnóstico.
        const text = await res.text().catch(() => '');
        throw new Error(`efi: token falhou (${res.status}): ${text.slice(0, 300)}`);
      }

      const json = (await res.json()) as { access_token: string; expires_in: number };
      cache = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
      return cache.token;
    },
  };
}
