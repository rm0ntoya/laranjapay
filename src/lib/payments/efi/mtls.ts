import { request as httpsRequest } from 'node:https';

/**
 * fetch mínimo via node:https com certificado de cliente PKCS#12 (.p12/.pfx) no handshake.
 * Mesma abordagem do onlyup/auth.ts (o ProxyAgent/undici quebra no bundle Nitro), adaptada
 * pra Efí: aqui NÃO há proxy nem host-header-override (aquilo era quirk do OnlyUp). A Efí
 * exige o certificado de cliente em TODA requisição — auth E chamadas de API — então este
 * shim é reaproveitado pelas duas camadas (auth.ts e http.ts).
 *
 * O formato .p12 é um container PKCS#12, exatamente o que a opção `pfx` do node:https
 * aceita. `passphrase` default '' (o .p12 fornecido não veio com senha declarada).
 */
export function createMtlsFetch(pfxBase64: string, passphrase: string): typeof fetch {
  const pfxBuf = pfxBase64 ? Buffer.from(pfxBase64, 'base64') : undefined;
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
          ...(pfxBuf ? { pfx: pfxBuf, passphrase } : {}),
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
    })) as typeof fetch;
}
