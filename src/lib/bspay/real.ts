import type { BspayClient, CreateQrCodeInput, CreateQrCodeResult, MakePaymentInput, MakePaymentResult } from './types';

export interface RealBspayConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  postbackUrl: string;
  fetchImpl?: typeof fetch;
}

interface TokenCache {
  accessToken: string;
  expiresAtMs: number;
}

const TOKEN_REFRESH_MARGIN_MS = 30_000;

export function createRealBspay(cfg: RealBspayConfig): BspayClient {
  const doFetch = cfg.fetchImpl ?? fetch;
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

  async function authedFetch(path: string, body: unknown): Promise<Record<string, unknown>> {
    const token = await getToken();
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`bspay: requisição para ${path} falhou (${res.status})`);
    return (await res.json()) as Record<string, unknown>;
  }

  return {
    async createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult> {
      const body = await authedFetch('/pix/qrcode', {
        amount: (input.amountCents / 100).toFixed(2),
        external_id: input.externalId,
        postbackUrl: cfg.postbackUrl,
        payerQuestion: input.description,
      });
      const bspayRef = String(body.transactionId ?? body.transaction_id ?? body.idTransaction ?? '');
      const qr = body.qrcode ?? body.qr_code ?? body.copy_paste ?? body.pix_copy_paste;
      if (!bspayRef || typeof qr !== 'string' || qr.length === 0) {
        throw new Error('bspay: resposta de createQrCode sem campo de QR code reconhecido');
      }
      return { bspayRef, qrCode: qr, copyPaste: qr };
    },

    async makePayment(input: MakePaymentInput): Promise<MakePaymentResult> {
      const body = await authedFetch('/pix/payment', {
        amount: (input.amountCents / 100).toFixed(2),
        external_id: input.externalId,
        description: input.description,
        creditParty: {
          key: input.creditParty.pixKey,
          keyType: input.creditParty.pixKeyType,
          name: input.creditParty.name,
        },
      });
      const bspayRef = String(body.transactionId ?? body.transaction_id ?? '');
      const status = body.status === 'PAID' || body.status === 'COMPLETED' ? 'accepted' : 'rejected';
      return { bspayRef, status };
    },
  };
}
