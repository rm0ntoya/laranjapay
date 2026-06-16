import { ProxyAgent, fetch as undiciFetch } from 'undici';
import type { BspayClient, CreateQrCodeInput, CreateQrCodeResult, MakePaymentInput, MakePaymentResult } from './types';
import { newNonce, signCashoutRequest } from './sign';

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
  // Dispatcher do proxy (Fixie) — injeta IP estático cadastrado na whitelist da BSPay.
  // IMPORTANTE: o ProxyAgent e o fetch precisam vir do MESMO undici (o do pacote),
  // senão o fetch interno do Node não reconhece o dispatcher e quebra com "fetch failed".
  const dispatcher = cfg.proxyUrl ? new ProxyAgent(cfg.proxyUrl) : undefined;
  const baseFetch = (cfg.fetchImpl ?? (dispatcher ? (undiciFetch as unknown as typeof fetch) : fetch));
  const doFetch: typeof fetch = (url, init) =>
    baseFetch(url as RequestInfo, (dispatcher ? { ...init, dispatcher } : init) as RequestInit);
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
  };
}
