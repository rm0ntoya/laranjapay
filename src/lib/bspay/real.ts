import { request as httpsRequest } from 'node:https';
import { HttpsProxyAgent } from 'https-proxy-agent';
import type { BalanceResult, BspayClient, BspayFeesResult, ConversionExecuteResult, ConversionRateResult, ConversionSimulateResult, CreateQrCodeInput, CreateQrCodeResult, CryptoDepositResult, MakePaymentInput, MakePaymentResult, SendCryptoResult, StaticWalletResult } from './types';
import { newNonce, signCashoutRequest } from './sign';

/** Resposta mínima compatível com os usos (.status/.ok/.json()/.text()). */
interface MiniResp {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

/**
 * POST via node:https com proxy opcional (Fixie). Usado em produção no lugar de fetch
 * porque o ProxyAgent do undici quebra no bundle Nitro (unenv stuba node:http2 ->
 * "http2.connect is not a function"). node:https + https-proxy-agent usa CONNECT em
 * HTTP/1, sem http2.
 */
function makeProxyPost(proxyUrl?: string) {
  const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
  return (url: string, init: { method?: string; headers?: Record<string, string>; body?: string }): Promise<MiniResp> =>
    new Promise<MiniResp>((resolve, reject) => {
      const u = new URL(url);
      const body = init.body ?? '';
      const req = httpsRequest(
        {
          hostname: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          method: init.method ?? 'POST',
          headers: { ...(init.headers ?? {}), 'content-length': Buffer.byteLength(body).toString() },
          agent,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (c) => { data += c; });
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            resolve({
              status,
              ok: status >= 200 && status < 300,
              text: async () => data,
              json: async () => JSON.parse(data),
            });
          });
        },
      );
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
}

export interface RealBspayConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  postbackUrl: string;
  /** Chave usada para assinar requisições de cashout (HMAC). Cai para clientSecret se ausente. */
  cashoutSigningKey?: string;
  /** Proxy de IP estático (ex.: Fixie) para passar na whitelist de IP da BSPay. */
  proxyUrl?: string;
  fetchImpl?: typeof fetch;
}

interface TokenCache {
  accessToken: string;
  expiresAtMs: number;
}

const TOKEN_REFRESH_MARGIN_MS = 30_000;

function toAmount(amountCents: number): number {
  return Math.round(amountCents) / 100;
}

export function createRealBspay(cfg: RealBspayConfig): BspayClient {
  // Testes injetam fetchImpl (mock). Produção usa node:https + proxy (Fixie) para
  // passar na whitelist de IP da BSPay sem depender de undici/http2.
  const proxyPost = makeProxyPost(cfg.proxyUrl);
  const doFetch = (cfg.fetchImpl
    ? (url: RequestInfo | URL, init?: RequestInit) => cfg.fetchImpl!(url, init)
    : (url: RequestInfo | URL, init?: RequestInit) =>
        proxyPost(String(url), {
          method: (init?.method as string) ?? 'POST',
          headers: (init?.headers as Record<string, string>) ?? {},
          body: init?.body as string | undefined,
        }) as unknown as Promise<Response>) as typeof fetch;
  let tokenCache: TokenCache | null = null;

  async function getToken(): Promise<string> {
    if (tokenCache && Date.now() < tokenCache.expiresAtMs - TOKEN_REFRESH_MARGIN_MS) {
      return tokenCache.accessToken;
    }
    const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
    const res = await doFetch(`${cfg.baseUrl}/oauth/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'content-type': 'application/json' },
      body: JSON.stringify({ grant_type: 'client_credentials' }),
    });
    if (!res.ok) throw new Error(`bspay: falha ao obter token de acesso (${res.status})`);
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error('bspay: resposta de oauth/token sem access_token');
    tokenCache = { accessToken: body.access_token, expiresAtMs: Date.now() + (body.expires_in ?? 0) * 1000 };
    return tokenCache.accessToken;
  }

  async function authedFetch(path: string, body: unknown, extraHeaders?: Record<string, string>): Promise<{ status: number; json: Record<string, unknown> }> {
    const token = await getToken();
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json', ...extraHeaders },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json };
  }

  return {
    async createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult> {
      const { status, json } = await authedFetch('/transactions/cashin', {
        amount: toAmount(input.amountCents),
        currency: 'BRL',
        external_id: input.externalId,
        payer: { name: input.payer.name, document: input.payer.document },
        postback_url: cfg.postbackUrl,
      });
      if (status < 200 || status >= 300) throw new Error(`bspay: requisição para /transactions/cashin falhou (${status})`);

      const data = (json.data ?? json) as Record<string, unknown>;
      const bspayRef = String(data.transaction_id ?? '');
      const paymentInfo = (data.payment_info ?? {}) as Record<string, unknown>;
      const qr = paymentInfo.qrcode;
      if (!bspayRef || typeof qr !== 'string' || qr.length === 0) {
        throw new Error('bspay: resposta de createQrCode sem campo de QR code reconhecido');
      }
      return { bspayRef, qrCode: qr, copyPaste: qr };
    },

    async makePayment(input: MakePaymentInput): Promise<MakePaymentResult> {
      const token = await getToken();
      const rawBody = JSON.stringify({
        external_id: input.externalId,
        amount: toAmount(input.amountCents),
        currency: 'BRL',
        key: input.creditParty.pixKey,
        key_type: input.creditParty.pixKeyType,
        name: input.creditParty.name,
      });

      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      };

      // HMAC só é exigido se a credencial tiver "signing_key" habilitada no Dashboard
      // (campo separado do client_secret). Sem isso, BSPay aceita sem os headers de assinatura.
      if (cfg.cashoutSigningKey) {
        const timestamp = Math.floor(Date.now() / 1000);
        const nonce = newNonce();
        headers['X-Signature'] = signCashoutRequest(timestamp, nonce, rawBody, cfg.cashoutSigningKey);
        headers['X-Timestamp'] = String(timestamp);
        headers['X-Nonce'] = nonce;
      }

      const res = await doFetch(`${cfg.baseUrl}/transactions/cashout`, {
        method: 'POST',
        headers,
        body: rawBody,
      });
      const respText = await res.text();
      if (res.status !== 200 && res.status !== 202) {
        // Log de diagnóstico (status + corpo) pra entender a recusa do provedor.
        console.error('[bspay-cashout] falha', {
          status: res.status,
          signed: !!cfg.cashoutSigningKey,
          body: respText.slice(0, 600),
        });
        throw new Error(`bspay: requisição para /transactions/cashout falhou (${res.status}): ${respText.slice(0, 300)}`);
      }
      const json = (respText ? JSON.parse(respText) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as Record<string, unknown>;
      const bspayRef = String(data.transaction_id ?? '');
      const statusRaw = String(data.status ?? '');
      const status: MakePaymentResult['status'] =
        statusRaw === 'pending' ? 'pending'
        : statusRaw === 'paid' || statusRaw === 'confirmed' || statusRaw === 'completed' ? 'accepted'
        : 'rejected';
      return { bspayRef, status };
    },

    async getBalance(): Promise<BalanceResult> {
      const token = await getToken();
      const res = await doFetch(`${cfg.baseUrl}/account/balance`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      } as RequestInit);
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`bspay: /account/balance falhou (${res.status}): ${text.slice(0, 200)}`);
      }
      const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as { balances?: Array<Record<string, unknown>> };
      const brl = (data.balances ?? []).find((b) => String(b.currency) === 'BRL') ?? {};
      const toCents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
      return {
        availableCents: toCents(brl.available),
        blockedCents: toCents(brl.blocked),
        pendingCents: toCents(brl.pending),
        totalCents: toCents(brl.total),
      };
    },

    async createCryptoDeposit({ asset, network, externalId, amount }): Promise<CryptoDepositResult> {
      // doc BSPay: amount é number. Enviado só na cobrança (com valor).
      const { status, json } = await authedFetch('/transactions/cashin', {
        currency: asset, chain: network, external_id: externalId, postback_url: cfg.postbackUrl,
        ...(amount ? { amount: Number(amount) } : {}),
      });
      if (status < 200 || status >= 300) {
        const detail = JSON.stringify(json).slice(0, 300);
        console.error('[bspay-crypto] cashin', status, detail);
        throw new Error(`bspay: cashin cripto falhou (${status}): ${detail}`);
      }
      const data = (json.data ?? json) as Record<string, unknown>;
      const paymentInfo = (data.payment_info ?? {}) as Record<string, unknown>;
      const depositAddress = String(
        data.deposit_address ?? data.address ?? data.wallet ?? data.qrcode ?? paymentInfo.address ?? paymentInfo.qrcode ?? '',
      );
      if (!depositAddress) {
        console.error('[bspay-crypto] cashin sem deposit_address', JSON.stringify(json).slice(0, 600));
        throw new Error('bspay: cashin cripto não retornou endereço de depósito');
      }
      return {
        bspayRef: String(data.transaction_id ?? ''),
        depositAddress,
        expiresAt: data.expires_at ? String(data.expires_at) : null,
      };
    },

    async createStaticWallet({ asset, network }): Promise<StaticWalletResult> {
      // doc BSPay: "Depósito livre sem vínculo a pedido". Reaproveita o cashin (sem amount),
      // que comprovadamente retorna deposit_address, com fallback de campos.
      const { status, json } = await authedFetch('/transactions/wallet', { currency: asset, chain: network });
      if (status < 200 || status >= 300) {
        const detail = JSON.stringify(json).slice(0, 300);
        console.error('[bspay-crypto] wallet', status, detail);
        throw new Error(`bspay: static wallet falhou (${status}): ${detail}`);
      }
      const data = (json.data ?? json) as Record<string, unknown>;
      const paymentInfo = (data.payment_info ?? {}) as Record<string, unknown>;
      const depositAddress = String(
        data.deposit_address ?? data.address ?? data.wallet ?? data.qrcode ?? paymentInfo.address ?? paymentInfo.qrcode ?? '',
      );
      if (!depositAddress) {
        console.error('[bspay-crypto] wallet sem deposit_address', JSON.stringify(json).slice(0, 600));
        throw new Error('bspay: static wallet não retornou endereço');
      }
      return { depositAddress };
    },

    async sendCrypto({ asset, network, address, amount, externalId }): Promise<SendCryptoResult> {
      const token = await getToken();
      const rawBody = JSON.stringify({ external_id: externalId, amount, currency: asset, network, key: address });
      const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      if (cfg.cashoutSigningKey) {
        const timestamp = Math.floor(Date.now() / 1000);
        const nonce = newNonce();
        headers['X-Signature'] = signCashoutRequest(timestamp, nonce, rawBody, cfg.cashoutSigningKey);
        headers['X-Timestamp'] = String(timestamp);
        headers['X-Nonce'] = nonce;
      }
      const res = await doFetch(`${cfg.baseUrl}/transactions/cashout`, { method: 'POST', headers, body: rawBody });
      const text = await res.text();
      if (res.status !== 200 && res.status !== 202) throw new Error(`bspay: sendCrypto falhou (${res.status}): ${text.slice(0, 300)}`);
      const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as Record<string, unknown>;
      const statusRaw = String(data.status ?? '');
      const status: SendCryptoResult['status'] = statusRaw === 'pending' ? 'pending'
        : statusRaw === 'paid' || statusRaw === 'confirmed' || statusRaw === 'completed' ? 'accepted'
        : statusRaw === '' ? 'pending' : 'rejected';
      return { bspayRef: String(data.transaction_id ?? ''), status };
    },

    async getConversionRate({ base, dest, amount }): Promise<ConversionRateResult> {
      const { status, json } = await authedFetch('/conversions/rate', { base_currency: base, destination_currency: dest, amount });
      if (status < 200 || status >= 300) throw new Error(`bspay: rate falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return { rate: String(data.rate ?? ''), estimatedAmount: String(data.estimated_amount ?? '') };
    },

    async simulateConversion({ base, dest, amount }): Promise<ConversionSimulateResult> {
      const { status, json } = await authedFetch('/conversions/simulate', { base_currency: base, destination_currency: dest, amount });
      if (status < 200 || status >= 300) throw new Error(`bspay: simulate falhou (${status})`);
      const data = (json.data ?? json) as Record<string, unknown>;
      return {
        fromAmount: String(data.from_amount ?? amount), toAmount: String(data.to_amount ?? ''),
        rate: String(data.rate ?? ''), spread: String(data.spread ?? '0'), fee: String(data.fee ?? '0'),
        expiresAt: String(data.expires_at ?? ''),
      };
    },

    async executeConversion({ base, dest, amount, externalId }): Promise<ConversionExecuteResult> {
      const token = await getToken();
      const rawBody = JSON.stringify({ base_currency: base, destination_currency: dest, amount, external_id: externalId });
      const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' };
      if (cfg.cashoutSigningKey) {
        const timestamp = Math.floor(Date.now() / 1000);
        const nonce = newNonce();
        headers['X-Signature'] = signCashoutRequest(timestamp, nonce, rawBody, cfg.cashoutSigningKey);
        headers['X-Timestamp'] = String(timestamp);
        headers['X-Nonce'] = nonce;
      }
      const res = await doFetch(`${cfg.baseUrl}/conversions/new`, { method: 'POST', headers, body: rawBody });
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) throw new Error(`bspay: executeConversion falhou (${res.status}): ${text.slice(0, 300)}`);
      const json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      const data = (json.data ?? json) as Record<string, unknown>;
      return {
        conversionId: String(data.conversion_id ?? ''), amountTo: String(data.amount_to ?? ''),
        rate: String(data.rate ?? ''), fee: String(data.fee ?? '0'),
      };
    },

    async getFees(): Promise<BspayFeesResult> {
      const token = await getToken();
      const res = await doFetch(`${cfg.baseUrl}/payments/fees`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      });
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`bspay: getFees falhou (${res.status}): ${text.slice(0, 200)}`);
      }
      const j = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
      // Mapeia a resposta da BSPay para bps/centavos. A BSPay retorna percentuais como número (ex. 3.5).
      // O formato exato de /payments/fees deve ser confirmado contra a doc da BSPay; o mapeamento
      // abaixo cobre o formato esperado, mas pode precisar ajuste se a resposta for diferente.
      const pct = (v: unknown) => Math.round(Number(v ?? 0) * 100); // 3.5 -> 350 bps
      const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100); // reais -> centavos
      return {
        cashInPercentBps: pct((j as Record<string, unknown>).cashInPercent ?? (j as Record<string, unknown>).pixInPercent),
        cashInFixedCents: cents((j as Record<string, unknown>).cashInFixed ?? 0),
        cashOutPercentBps: pct((j as Record<string, unknown>).cashOutPercent ?? (j as Record<string, unknown>).pixOutPercent),
        cashOutFixedCents: cents((j as Record<string, unknown>).cashOutFixed ?? 0),
      };
    },
  };
}
