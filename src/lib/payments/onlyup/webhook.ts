import { timingSafeEqual } from 'node:crypto';
import type { TxStatus } from '../types';

export interface OnlyUpEvent {
  externalId: string;
  providerRef: string;
  type: 'PIX_IN' | 'PIX_OUT';
  status: TxStatus;
  endToEndId: string | null;
  counterparty: { name: string | null; document: string | null } | null;
}

function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'CONCLUIDA': return 'paid';
    case 'REMOVIDA_PELO_USUARIO_RECEBEDOR':
    case 'REMOVIDA_PELO_PSP': return 'canceled';
    case 'FALHA':
    case 'DEVOLVIDA': return 'failed';
    default: return 'pending';
  }
}

/**
 * Extrai o externalId de uma entrada PIX do webhook.
 * Prioridade: infoAdicionais[nome=ref] (metadado do merchant, ecoado do /cob)
 * → infoPagador no formato "ref:{id}" (legado/fallback)
 * → txid como último recurso.
 */
function extractExternalId(entry: Record<string, unknown>, txid: string): string {
  const adicionals = Array.isArray(entry.infoAdicionais) ? (entry.infoAdicionais as Array<Record<string, unknown>>) : [];
  const refItem = adicionals.find(i => String(i.nome ?? '') === 'ref');
  if (refItem?.valor) return String(refItem.valor);

  const infoPagador = String(entry.infoPagador ?? '');
  if (infoPagador.startsWith('ref:')) return infoPagador.slice(4);

  return txid;
}

/**
 * Valida o header customizado enviado pela OnlyUp.
 * Comparação em tempo constante para evitar timing attack.
 */
export function validateOnlyUpHeader(
  headers: Record<string, string | undefined>,
  headerName: string,
  expectedValue: string,
): boolean {
  const actual = headers[headerName.toLowerCase()] ?? '';
  if (!actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expectedValue);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Parseia evento webhook da OnlyUp.
 *
 * Cash-in: payload BACEN com campo `pix` (array). O externalId é extraído de
 * `infoAdicionais[nome=ref]` (metadado do merchant ecoado do /cob) ou, como
 * fallback, de `infoPagador` no formato "ref:{externalId}".
 *
 * Cash-out: payload com `idempotencyKey` (que é o externalId que enviamos).
 */
export function parseOnlyUpEvent(rawBody: string): OnlyUpEvent | null {
  let payload: Record<string, unknown> | null = null;
  try {
    payload = rawBody ? JSON.parse(rawBody) as Record<string, unknown> : null;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;

  // Cash-in: payload BACEN com campo "pix"
  if (Array.isArray(payload.pix) && payload.pix.length > 0) {
    const entry = payload.pix[0] as Record<string, unknown>;
    const txid = String(entry.txid ?? '');
    if (!txid) return null;

    const externalId = extractExternalId(entry, txid);

    const pagador = entry.pagador as Record<string, unknown> | null | undefined;
    return {
      externalId,
      providerRef: `in:${txid}`,
      type: 'PIX_IN',
      status: 'paid', // webhook de cash-in só dispara quando o pagamento é confirmado
      endToEndId: entry.endToEndId != null ? String(entry.endToEndId) : null,
      counterparty: pagador ? {
        name: pagador.nome != null ? String(pagador.nome) : null,
        document: (pagador.cpf ?? pagador.cnpj) != null ? String(pagador.cpf ?? pagador.cnpj) : null,
      } : null,
    };
  }

  // Cash-out: payload com idempotencyKey
  const idempotencyKey = String(payload.idempotencyKey ?? '');
  if (idempotencyKey) {
    return {
      externalId: idempotencyKey,
      providerRef: `out:${idempotencyKey}`,
      type: 'PIX_OUT',
      status: mapStatus(payload.status),
      endToEndId: payload.endToEndId != null ? String(payload.endToEndId) : null,
      counterparty: null,
    };
  }

  return null;
}
