import { request as httpsRequest } from 'node:https';
import { HttpsProxyAgent } from 'https-proxy-agent';
import type {
  BalanceResult,
  CashInInput,
  CashInResult,
  CashOutInput,
  CashOutResult,
  CryptoConfigResult,
  CryptoQuoteResult,
  CryptoWallet,
  CryptoWithdrawInput,
  CryptoWithdrawResult,
  CryptoWithdrawStatusResult,
  DecodeResult,
  PixProvider,
  ProviderTx,
  TreasuryProvider,
  TxStatus,
} from '../types';

/** Resposta mínima compatível com os usos (.status/.ok/.json()/.text()). */
interface MiniResp {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

/**
 * Request via node:https com proxy opcional (Fixie). Usado em produção no lugar de fetch
 * porque o ProxyAgent do undici quebra no bundle Nitro (unenv stuba node:http2 ->
 * "http2.connect is not a function"). node:https + https-proxy-agent usa CONNECT em
 * HTTP/1, sem http2. A GGPix exige IP whitelist em /pix/out e /crypto/withdraw, então
 * todo egress sai pelo IP estático da Fixie.
 */
function makeProxyRequest(proxyUrl?: string) {
  const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
  return (url: string, init: { method?: string; headers?: Record<string, string>; body?: string }): Promise<MiniResp> =>
    new Promise<MiniResp>((resolve, reject) => {
      const u = new URL(url);
      const body = init.body ?? '';
      const headers: Record<string, string> = { ...(init.headers ?? {}) };
      if (body) headers['content-length'] = Buffer.byteLength(body).toString();
      const req = httpsRequest(
        {
          hostname: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          method: init.method ?? 'GET',
          headers,
          agent,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (c) => {
            data += c;
          });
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

export interface RealGgpixConfig {
  baseUrl: string;
  apiKey: string;
  webhookUrl: string;
  /** Proxy de IP estático (ex.: Fixie) para passar na whitelist de IP da GGPix. */
  proxyUrl?: string;
  fetchImpl?: typeof fetch;
}

/** Erro tipado para 409 (externalId duplicado) sem providerRef recuperável. */
export class GgpixDuplicateError extends Error {
  constructor(public readonly externalId: string) {
    super(`ggpix: externalId duplicado (409) sem providerRef recuperável: ${externalId}`);
    this.name = 'GgpixDuplicateError';
  }
}

/** Mapeia status interno da GGPix (PENDING/COMPLETE/FAILED/CANCELED) para TxStatus. */
function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'COMPLETE':
    case 'COMPLETED':
    case 'PAID':
      return 'paid';
    case 'FAILED':
      return 'failed';
    case 'CANCELED':
    case 'CANCELLED':
      return 'canceled';
    default:
      return 'pending';
  }
}

function toIntOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function createRealGgpix(cfg: RealGgpixConfig): PixProvider & TreasuryProvider {
  // Testes injetam fetchImpl (mock). Produção usa node:https + proxy (Fixie) para
  // passar na whitelist de IP da GGPix sem depender de undici/http2.
  const proxyRequest = makeProxyRequest(cfg.proxyUrl);
  const doFetch = (cfg.fetchImpl
    ? (url: RequestInfo | URL, init?: RequestInit) => cfg.fetchImpl!(url, init)
    : (url: RequestInfo | URL, init?: RequestInit) =>
        proxyRequest(String(url), {
          method: (init?.method as string) ?? 'GET',
          headers: (init?.headers as Record<string, string>) ?? {},
          body: init?.body as string | undefined,
        }) as unknown as Promise<Response>) as typeof fetch;

  function authHeaders(): Record<string, string> {
    // GGPix usa chave estática — sem token cache, sem OAuth.
    return { 'X-API-Key': cfg.apiKey, 'content-type': 'application/json' };
  }

  /** GET autenticado. Lança em não-2xx com status + corpo truncado (sem PII). */
  async function apiGet(path: string): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: 'GET',
      headers: authHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (res.status < 200 || res.status >= 300) {
      console.error('[ggpix] GET falhou', { path, status: res.status, body: text.slice(0, 300) });
      throw new Error(`ggpix: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    }
    return (text ? JSON.parse(text) : {}) as Record<string, unknown>;
  }

  /** POST autenticado. Retorna status + json para o chamador tratar 409 etc. */
  async function apiPostRaw(path: string, body: unknown): Promise<{ status: number; text: string; json: Record<string, unknown> }> {
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
    } catch {
      json = {};
    }
    return { status: res.status, text, json };
  }

  /** POST autenticado que lança em não-2xx. */
  async function apiPost(path: string, body: unknown): Promise<Record<string, unknown>> {
    const { status, text, json } = await apiPostRaw(path, body);
    if (status < 200 || status >= 300) {
      console.error('[ggpix] POST falhou', { path, status, body: text.slice(0, 300) });
      throw new Error(`ggpix: POST ${path} falhou (${status}): ${text.slice(0, 300)}`);
    }
    return json;
  }

  return {
    providerName: 'ggpix',
    async cashIn(input: CashInInput): Promise<CashInResult> {
      const json = await apiPost('/pix/in', {
        amountCents: input.amountCents,
        description: input.description,
        payerName: input.payer.name,
        payerDocument: input.payer.document,
        ...(input.payer.email ? { payerEmail: input.payer.email } : {}),
        ...(input.payer.phone ? { payerPhone: input.payer.phone } : {}),
        externalId: input.externalId,
        webhookUrl: cfg.webhookUrl,
      });
      const fees = (json.fees ?? {}) as Record<string, unknown>;
      const providerRef = String(json.id ?? '');
      const copyPaste = String(json.pixCopyPaste ?? '');
      if (!providerRef || !copyPaste) {
        console.error('[ggpix] cashIn resposta incompleta', { status: json.status, hasId: !!json.id, hasCopyPaste: !!json.pixCopyPaste });
        throw new Error('ggpix: resposta de /pix/in sem id ou pixCopyPaste');
      }
      return { providerRef, copyPaste, gatewayFeeCents: toIntOrNull(fees.total) };
    },

    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      const { status, text, json } = await apiPostRaw('/pix/out', {
        amountCents: input.amountCents,
        pixKey: input.pixKey,
        pixKeyType: input.pixKeyType,
        externalId: input.externalId,
        ...(input.recipientDocument ? { recipientDocument: input.recipientDocument } : {}),
        ...(input.description ? { description: input.description } : {}),
        webhookUrl: cfg.webhookUrl,
      });

      // 409 = externalId duplicado → idempotente. Não lança: devolve o estado conhecido
      // como pending. Se o corpo trouxer o id, reaproveita; senão, erro tipado de dedupe.
      if (status === 409) {
        const providerRef = String(json.id ?? '');
        if (providerRef) {
          return { providerRef, status: 'pending' };
        }
        throw new GgpixDuplicateError(input.externalId);
      }

      if (status < 200 || status >= 300) {
        console.error('[ggpix] cashOut falhou', { status, body: text.slice(0, 300) });
        throw new Error(`ggpix: POST /pix/out falhou (${status}): ${text.slice(0, 300)}`);
      }

      const providerRef = String(json.id ?? '');
      const statusRaw = String(json.status ?? '').toUpperCase();
      if (statusRaw === 'FAILED') {
        return { providerRef, status: 'failed', failureReason: json.failureReason ? String(json.failureReason) : undefined };
      }
      return { providerRef, status: mapStatus(statusRaw) };
    },

    async getBalance(): Promise<BalanceResult> {
      const json = await apiGet('/balance');
      return { availableCents: Math.round(Number(json.balance ?? 0)) };
    },

    async decode(copyPaste: string): Promise<DecodeResult> {
      const json = await apiPost('/pix/decode', { payload: copyPaste });
      return {
        beneficiaryName: String(json.beneficiaryName ?? ''),
        city: json.city != null ? String(json.city) : null,
        // amount já vem em centavos por doc; null em PIX dinâmico (sem valor fixo).
        amountCents: toIntOrNull(json.amountCents ?? json.amount),
        pixKey: json.pixKey != null ? String(json.pixKey) : null,
        institution: json.institution != null ? String(json.institution) : null,
      };
    },

    async getTransaction(providerRef: string): Promise<ProviderTx> {
      const json = await apiGet(`/transactions/${encodeURIComponent(providerRef)}`);
      const type = String(json.type ?? '').toUpperCase() === 'PIX_OUT' ? 'PIX_OUT' : 'PIX_IN';
      const partyRaw = (type === 'PIX_IN' ? json.payer : json.recipient) as Record<string, unknown> | null | undefined;
      const counterparty = partyRaw
        ? {
            name: partyRaw.name != null ? String(partyRaw.name) : null,
            document: partyRaw.document != null ? String(partyRaw.document) : null,
            bankName: partyRaw.bankName != null ? String(partyRaw.bankName) : null,
          }
        : null;
      return {
        providerRef: String(json.id ?? providerRef),
        type,
        status: mapStatus(json.status),
        amountCents: Math.round(Number(json.amount ?? 0)),
        gatewayFeeCents: toIntOrNull(json.gatewayFee),
        netAmountCents: toIntOrNull(json.netAmount),
        endToEndId: json.endToEndId != null ? String(json.endToEndId) : null,
        paidAt: json.paidAt != null ? String(json.paidAt) : null,
        counterparty,
      };
    },

    // ---- TreasuryProvider (cripto BRL→USDT) ----

    async cryptoConfig(): Promise<CryptoConfigResult> {
      const json = await apiGet('/crypto/config');
      return {
        enabled: Boolean(json.enabled),
        minAmountBRLCents: Math.round(Number(json.minAmountBRLCents ?? 0)),
        maxAmountBRLCents: Math.round(Number(json.maxAmountBRLCents ?? 0)),
      };
    },

    async cryptoQuote(amountBRLCents: number): Promise<CryptoQuoteResult> {
      const json = await apiGet(`/crypto/quote?amountBRLCents=${encodeURIComponent(String(amountBRLCents))}`);
      return {
        estimatedUSDT: Number(json.estimatedUSDT ?? 0),
        hasLiquidity: Boolean(json.hasLiquidity),
      };
    },

    async cryptoWallets(): Promise<CryptoWallet[]> {
      const json = await apiGet('/crypto/wallets');
      const wallets = Array.isArray(json.wallets) ? (json.wallets as Array<Record<string, unknown>>) : [];
      return wallets.map((w) => ({
        id: String(w.id ?? ''),
        address: String(w.address ?? ''),
        label: w.label != null ? String(w.label) : null,
      }));
    },

    async cryptoWithdraw(input: CryptoWithdrawInput): Promise<CryptoWithdrawResult> {
      const { status, text, json } = await apiPostRaw('/crypto/withdraw', {
        amountBRLCents: input.amountBRLCents,
        externalId: input.externalId,
        ...(input.walletId ? { walletId: input.walletId } : {}),
        ...(input.walletAddress ? { walletAddress: input.walletAddress } : {}),
        webhookUrl: cfg.webhookUrl,
      });

      // 409 = externalId duplicado → idempotente.
      if (status === 409) {
        const providerRef = String(json.id ?? '');
        if (providerRef) {
          return { providerRef, status: 'pending', estimatedUSDT: Number(json.estimatedUSDT ?? 0) };
        }
        throw new GgpixDuplicateError(input.externalId);
      }

      if (status < 200 || status >= 300) {
        console.error('[ggpix] cryptoWithdraw falhou', { status, body: text.slice(0, 300) });
        throw new Error(`ggpix: POST /crypto/withdraw falhou (${status}): ${text.slice(0, 300)}`);
      }

      return {
        providerRef: String(json.id ?? ''),
        status: mapStatus(json.status),
        estimatedUSDT: Number(json.estimatedUSDT ?? 0),
      };
    },

    async cryptoWithdrawStatus(providerRef: string): Promise<CryptoWithdrawStatusResult> {
      const json = await apiGet(`/crypto/withdraw/${encodeURIComponent(providerRef)}`);
      return {
        status: mapStatus(json.status),
        actualUSDT: json.actualUSDT != null ? Number(json.actualUSDT) : null,
        txHash: json.txHash != null ? String(json.txHash) : null,
        failureReason: json.failureReason ? String(json.failureReason) : undefined,
      };
    },
  };
}
