/**
 * HTTP mínimo da Asaas: header access_token, JSON, tradução de erro.
 * Asaas não tem whitelist de IP — egress direto, sem proxy (diferente de GGPix/OnlyUp).
 */
export interface AsaasHttpConfig {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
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
  const doFetch = cfg.fetchImpl ?? fetch;
  const headers = { access_token: cfg.apiKey, 'content-type': 'application/json' };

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
