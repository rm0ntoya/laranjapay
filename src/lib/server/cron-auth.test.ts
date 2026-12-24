import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { verifyCronRequest } from './cron-auth';

const URL_CRON = 'https://laranja.site/api/cron/card-balance-release';

function req(headers: Record<string, string> = {}, method = 'POST'): Request {
  return new Request(URL_CRON, { method, headers, ...(method === 'POST' ? { body: '{}' } : {}) });
}

/** Assina `header.payload` com HMAC-SHA256, formato do JWT do QStash. */
async function assinar(key: string, headerPayload: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(headerPayload));
  const b64 = Buffer.from(new Uint8Array(sig)).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${headerPayload}.${b64}`;
}

describe('verifyCronRequest', () => {
  const original = { ...process.env };

  beforeEach(() => {
    delete process.env.CRON_SECRET;
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    delete process.env.QSTASH_NEXT_SIGNING_KEY;
  });
  afterEach(() => {
    process.env = { ...original };
  });

  it('libera quando nada está configurado (dev local)', async () => {
    expect(await verifyCronRequest(req())).toBe(true);
  });

  it('aceita CRON_SECRET no Authorization (Vercel Cron, que invoca por GET)', async () => {
    process.env.CRON_SECRET = 'segredo';
    expect(await verifyCronRequest(req({ authorization: 'Bearer segredo' }, 'GET'))).toBe(true);
  });

  it('recusa Authorization errado', async () => {
    process.env.CRON_SECRET = 'segredo';
    expect(await verifyCronRequest(req({ authorization: 'Bearer outro' }))).toBe(false);
  });

  it('aceita assinatura válida do QStash', async () => {
    process.env.QSTASH_CURRENT_SIGNING_KEY = 'sig_key';
    const jwt = await assinar('sig_key', 'aGVhZGVy.cGF5bG9hZA');
    expect(await verifyCronRequest(req({ 'upstash-signature': jwt }))).toBe(true);
  });

  it('aceita assinatura válida contra a NEXT key', async () => {
    process.env.QSTASH_CURRENT_SIGNING_KEY = 'antiga';
    process.env.QSTASH_NEXT_SIGNING_KEY = 'nova';
    const jwt = await assinar('nova', 'aGVhZGVy.cGF5bG9hZA');
    expect(await verifyCronRequest(req({ 'upstash-signature': jwt }))).toBe(true);
  });

  it('recusa assinatura do QStash inválida', async () => {
    process.env.QSTASH_CURRENT_SIGNING_KEY = 'sig_key';
    const jwt = await assinar('outra_key', 'aGVhZGVy.cGF5bG9hZA');
    expect(await verifyCronRequest(req({ 'upstash-signature': jwt }))).toBe(false);
  });

  // Regressão do incidente: com CRON_SECRET presente e as signing keys AUSENTES, o código
  // antigo entrava no ramo do CRON_SECRET e exigia um header que o QStash não manda — 401 em
  // todo cron. Hoje as duas provas são independentes, então o header repassado pelo QStash
  // (Upstash-Forward-Authorization) resolve.
  it('aceita CRON_SECRET repassado pelo QStash mesmo sem signing keys', async () => {
    process.env.CRON_SECRET = 'segredo';
    expect(
      await verifyCronRequest(req({ authorization: 'Bearer segredo', 'upstash-signature': 'x.y.z' })),
    ).toBe(true);
  });

  it('aceita assinatura do QStash mesmo com CRON_SECRET configurado e ausente no header', async () => {
    process.env.CRON_SECRET = 'segredo';
    process.env.QSTASH_CURRENT_SIGNING_KEY = 'sig_key';
    const jwt = await assinar('sig_key', 'aGVhZGVy.cGF5bG9hZA');
    expect(await verifyCronRequest(req({ 'upstash-signature': jwt }))).toBe(true);
  });

  it('recusa requisição sem prova nenhuma quando há CRON_SECRET', async () => {
    process.env.CRON_SECRET = 'segredo';
    expect(await verifyCronRequest(req())).toBe(false);
  });
});
