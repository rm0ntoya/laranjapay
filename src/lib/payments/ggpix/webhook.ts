import { createHmac, timingSafeEqual } from 'node:crypto';
import type { TxStatus } from '../types';

/** Idade máxima aceitável da assinatura (anti-replay), em segundos. */
const MAX_AGE_SECONDS = 300;

/**
 * Valida a assinatura HMAC do webhook GGPix.
 * Header: `X-Webhook-Signature: t=<unix>,v1=<hex>`.
 * Assinatura = HMAC-SHA256(secret, `${t}.${rawBody}`).
 *
 * Rejeita: header ausente/malformado, idade > 300s, ou HMAC divergente.
 * Comparação em tempo constante (timingSafeEqual).
 */
export function validateHmac(rawBody: string, signatureHeader: string | null | undefined, secret: string): boolean {
  if (!signatureHeader) return false;

  let t: string | undefined;
  let v1: string | undefined;
  for (const part of signatureHeader.split(',')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 't') t = value;
    else if (key === 'v1') v1 = value;
  }
  if (!t || !v1) return false;

  const ts = Number(t);
  if (!Number.isFinite(ts)) return false;
  const ageSeconds = Math.floor(Date.now() / 1000) - ts;
  // rejeita replay antigo; também rejeita timestamps muito no futuro (clock skew/forjado).
  if (ageSeconds > MAX_AGE_SECONDS || ageSeconds < -MAX_AGE_SECONDS) return false;

  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');

  let provided: Buffer;
  let expectedBuf: Buffer;
  try {
    provided = Buffer.from(v1, 'hex');
    expectedBuf = Buffer.from(expected, 'hex');
  } catch {
    return false;
  }
  if (provided.length !== expectedBuf.length) return false;
  return timingSafeEqual(provided, expectedBuf);
}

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

export interface GgpixEvent {
  externalId: string;
  providerRef: string;
  type: 'PIX_IN' | 'PIX_OUT';
  status: TxStatus;
  gatewayFeeCents: number | null;
  netAmountCents: number | null;
  endToEndId: string | null;
  counterparty: { name: string | null; document: string | null; bankName: string | null } | null;
  failureReason?: string;
}

/**
 * Parser tolerante do payload do webhook GGPix. Retorna null em JSON malformado
 * ou sem externalId. Mapeia status COMPLETE→paid etc.
 */
export function parseGgpixEvent(rawBody: string): GgpixEvent | null {
  let payload: Record<string, unknown> | null = null;
  try {
    payload = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;

  const externalId = String(payload.externalId ?? '');
  if (!externalId) return null;

  const type = String(payload.type ?? '').toUpperCase() === 'PIX_OUT' ? 'PIX_OUT' : 'PIX_IN';
  const partyRaw = (type === 'PIX_IN' ? payload.payer : payload.recipient) as Record<string, unknown> | null | undefined;
  const counterparty = partyRaw
    ? {
        name: partyRaw.name != null ? String(partyRaw.name) : null,
        document: partyRaw.document != null ? String(partyRaw.document) : null,
        bankName: partyRaw.bankName != null ? String(partyRaw.bankName) : null,
      }
    : null;

  return {
    externalId,
    providerRef: String(payload.transactionId ?? payload.id ?? ''),
    type,
    status: mapStatus(payload.status),
    gatewayFeeCents: toIntOrNull(payload.gatewayFee),
    netAmountCents: toIntOrNull(payload.netAmount),
    endToEndId: payload.endToEndId != null ? String(payload.endToEndId) : null,
    counterparty,
    failureReason: payload.failureReason ? String(payload.failureReason) : undefined,
  };
}
