import { createMtlsFetch } from './mtls';
import { createEfiAuth } from './auth';
import { efiBaseUrl, type EfiConfig } from './config';

interface EfiErrorBody {
  nome?: string;
  mensagem?: string;
  error?: string;
  error_description?: string;
}

/** Extrai a mensagem mais legível do corpo de erro da Efí, com fallback pro texto cru. */
function efiErrorMessage(text: string): string {
  try {
    const parsed = JSON.parse(text) as EfiErrorBody;
    const msg = parsed.mensagem ?? parsed.error_description ?? parsed.nome ?? parsed.error;
    if (msg) return String(msg);
  } catch {
    /* corpo não-JSON: cai no truncado */
  }
  return text.slice(0, 300);
}

export type EfiHttp = {
  get(path: string): Promise<Record<string, unknown>>;
  post(path: string, body: unknown): Promise<Record<string, unknown>>;
  put(path: string, body: unknown): Promise<Record<string, unknown>>;
  del(path: string): Promise<Record<string, unknown>>;
};

/**
 * HTTP autenticado da Efí. Ao contrário da Asaas (header access_token), a Efí usa Bearer
 * token (OAuth) MAIS o certificado mTLS em TODA chamada — não só na de auth. Por isso o
 * mesmo fetch mTLS é compartilhado com o createEfiAuth (mesma conexão TLS de cliente).
 */
export function createEfiHttp(cfg: EfiConfig): EfiHttp {
  const doFetch = cfg.fetchImpl ?? createMtlsFetch(cfg.pfxBase64, cfg.pfxPassphrase ?? '');
  // auth usa o MESMO fetch (mesmo cert mTLS) — Efí exige o cert também no /oauth/token.
  const auth = createEfiAuth({ ...cfg, fetchImpl: doFetch });
  const baseUrl = efiBaseUrl(cfg.sandbox);

  async function run(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<Record<string, unknown>> {
    const token = await auth.getToken();
    const res = await doFetch(`${baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    if (res.status < 200 || res.status >= 300) {
      // NUNCA logar o Bearer token. Corpo truncado da Efí é seguro (não ecoa credenciais).
      console.error('[efi] request falhou', { method, path, status: res.status, body: text.slice(0, 300) });
      throw new Error(`efi: ${method} ${path} falhou (${res.status}): ${efiErrorMessage(text)}`);
    }
    return (text ? JSON.parse(text) : {}) as Record<string, unknown>;
  }

  return {
    get: (path: string) => run('GET', path),
    post: (path: string, body: unknown) => run('POST', path, body),
    put: (path: string, body: unknown) => run('PUT', path, body),
    del: (path: string) => run('DELETE', path),
  };
}
