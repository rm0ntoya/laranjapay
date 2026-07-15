import { request as httpsRequest } from 'node:https';
import { HttpsProxyAgent } from 'https-proxy-agent';

/**
 * HTTP mínimo da Asaas: header access_token, JSON, tradução de erro.
 * Com a whitelist de IP habilitada na conta Asaas (2026-07-11), todo egress precisa
 * sair pelo proxy de IP fixo (Squid na EC2) — mesmo padrão do GGPix/OnlyUp. Sem
 * proxyUrl, cai no fetch direto (dev local, testes).
 */
export interface AsaasHttpConfig {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
  /** Proxy de IP estático pra passar na whitelist de IP da conta Asaas. */
  proxyUrl?: string;
}

/** fetch mínimo via node:https com proxy CONNECT — mesmo racional do makeProxyRequest
 *  do ggpix/real.ts: o ProxyAgent do undici quebra no bundle Nitro (http2 stubado). */
function makeProxyFetch(proxyUrl: string): typeof fetch {
  const agent = new HttpsProxyAgent(proxyUrl);
  return ((url: RequestInfo | URL, init?: RequestInit) =>
    new Promise((resolve, reject) => {
      const u = new URL(String(url));
      const body = (init?.body as string) ?? '';
      const headers: Record<string, string> = { ...((init?.headers as Record<string, string>) ?? {}) };
      if (body) headers['content-length'] = Buffer.byteLength(body).toString();
      const req = httpsRequest(
        {
          hostname: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          method: init?.method ?? 'GET',
          headers,
          agent,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (c) => { data += c; });
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            resolve({ status, text: async () => data } as Response);
          });
        },
      );
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    })) as typeof fetch;
}

interface AsaasErrorBody {
  errors?: Array<{ code?: string; description?: string }>;
}

function firstErrorDescription(text: string): string {
  try {
    const parsed = JSON.parse(text) as AsaasErrorBody;
    const d = parsed.errors?.[0]?.description;
    if (d) return d;
  } catch {
    /* corpo não-JSON: cai no truncado */
  }
  return text.slice(0, 300);
}

export function createAsaasHttp(cfg: AsaasHttpConfig) {
  const doFetch = cfg.fetchImpl ?? (cfg.proxyUrl ? makeProxyFetch(cfg.proxyUrl) : fetch);
  // user-agent explícito: a Asaas rejeita requests sem ele (400 "É obrigatório preencher
  // User-Agent"), e o caminho via node:https (proxy) não manda nenhum por padrão.
  const headers = { access_token: cfg.apiKey, 'content-type': 'application/json', 'user-agent': 'LaranjaPay/1.0' };

  async function run(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    if (res.status < 200 || res.status >= 300) {
      // NUNCA logar a apiKey. Corpo truncado é seguro (Asaas não ecoa a chave).
      console.error('[asaas] request falhou', { method, path, status: res.status, body: text.slice(0, 300) });
      throw new Error(`asaas: ${method} ${path} falhou (${res.status}): ${firstErrorDescription(text)}`);
    }
    return (text ? JSON.parse(text) : {}) as Record<string, unknown>;
  }

  return {
    get: (path: string) => run('GET', path),
    post: (path: string, body: unknown) => run('POST', path, body),
    del: (path: string) => run('DELETE', path),
  };
}

export type AsaasHttp = ReturnType<typeof createAsaasHttp>;
