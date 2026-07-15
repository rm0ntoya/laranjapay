import { timingSafeEqual } from 'node:crypto';
import type { TxStatus } from '../types';

export interface OnlyUpEvent {
  externalId: string;
  providerRef: string;
  type: 'PIX_IN' | 'PIX_OUT';
  status: TxStatus;
  endToEndId: string | null;
  counterparty: { name: string | null; document: string | null } | null;
  /** true when externalId is providerRef (not UUID) — handler must resolve via DB */
  needsProviderRefLookup?: boolean;
}

function mapStatusBacen(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'CONCLUIDA': return 'paid';
    case 'REMOVIDA_PELO_USUARIO_RECEBEDOR':
    case 'REMOVIDA_PELO_PSP': return 'canceled';
    case 'FALHA':
    case 'DEVOLVIDA': return 'failed';
    default: return 'pending';
  }
}

/** Status do webhook `type: "TRANSFER"` (cash-out real observado em produção) — mistura
 *  enum em inglês (LIQUIDATED) com os mesmos valores em português do formato BACEN
 *  legado. Desconhecido fica 'pending' (no-op seguro — não reverte nem confirma à toa;
 *  ver `processTransferEvent`, que só age em 'paid'/'failed'/'canceled'). */
function mapTransferStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'LIQUIDATED':
    case 'PAID':
    case 'CONCLUIDA':
      return 'paid';
    case 'CANCELLED':
    case 'CANCELED':
    case 'REMOVIDA_PELO_USUARIO_RECEBEDOR':
    case 'REMOVIDA_PELO_PSP':
      return 'canceled';
    case 'FAILED':
    case 'REJECTED':
    case 'REFUSED':
    case 'FALHA':
    case 'DEVOLVIDA':
      return 'failed';
    default:
      return 'pending';
  }
}

function extractExternalId(entry: Record<string, unknown>, txid: string): string {
  const adicionals = Array.isArray(entry.infoAdicionais) ? (entry.infoAdicionais as Array<Record<string, unknown>>) : [];
  const refItem = adicionals.find(i => String(i.nome ?? '') === 'ref');
  if (refItem?.valor) return String(refItem.valor);

  const infoPagador = String(entry.infoPagador ?? '');
  if (infoPagador.startsWith('ref:')) return infoPagador.slice(4);

  return txid;
}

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
 * Suporta três formatos:
 * 1. Novo formato PIX_IN/PIX_OUT: {data: {txId, status: "LIQUIDATED", ...}, type: "RECEIVE"|"SEND"}
 * 2. Formato real de cash-out em produção: {data: {id, status, idempotencyKey,
 *    creditDebitType: "DEBIT"}, type: "TRANSFER"}
 * 3. Formato BACEN legado: {pix: [{txid, ...}]} ou {idempotencyKey}
 *
 * Para o formato novo de PIX_IN, externalId = providerRef = 'in:' + txId e
 * needsProviderRefLookup = true (handler faz lookup no DB para obter UUID).
 */
export function parseOnlyUpEvent(rawBody: string): OnlyUpEvent | null {
  let payload: Record<string, unknown> | null = null;
  try {
    payload = rawBody ? JSON.parse(rawBody) as Record<string, unknown> : null;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;

  // Novo formato OnlyUp: {data: {txId, status, payment, endToEndId}, type}
  if (payload.data && typeof payload.data === 'object' && payload.type) {
    const data = payload.data as Record<string, unknown>;
    const type = String(payload.type);

    if (type === 'RECEIVE' || type === 'PIX_IN') {
      const txId = String(data.txId ?? data.txid ?? '');
      if (!txId) return null;

      const status = String(data.status ?? '').toUpperCase();
      const isPaid = status === 'LIQUIDATED' || status === 'PAID' || status === 'CONCLUIDA';
      if (!isPaid) return null;

      const providerRef = `in:${txId}`;
      const debtor = data.debtorAccount as Record<string, unknown> | null | undefined;

      return {
        externalId: providerRef,
        providerRef,
        type: 'PIX_IN',
        status: 'paid',
        endToEndId: data.endToEndId != null ? String(data.endToEndId) : null,
        counterparty: debtor ? {
          name: debtor.name != null ? String(debtor.name) : null,
          document: debtor.document != null ? String(debtor.document) : null,
        } : null,
        needsProviderRefLookup: true,
      };
    }

    // PIX_OUT via novo formato
    if (type === 'SEND' || type === 'PIX_OUT') {
      const externalId = String(data.idempotencyKey ?? data.txId ?? '');
      if (!externalId) return null;
      return {
        externalId,
        providerRef: `out:${externalId}`,
        type: 'PIX_OUT',
        status: mapStatusBacen(data.status),
        endToEndId: data.endToEndId != null ? String(data.endToEndId) : null,
        counterparty: null,
      };
    }

    // Formato real observado em produção pra cash-out: {type: "TRANSFER", data: {id,
    // status: "LIQUIDATED", idempotencyKey, creditDebitType: "DEBIT", ...}} — nem "SEND"
    // nem "PIX_OUT" (os dois tipos que o parser tratava antes), então caía sempre em
    // `parsed: false` e a transação ficava presa em 'processing' pra sempre (saldo já
    // debitado, nunca confirmado nem revertido). creditDebitType distingue DEBIT (saque
    // nosso) de CREDIT (não usado aqui — ignorado até termos caso real que precise).
    if (type === 'TRANSFER') {
      if (String(data.creditDebitType ?? '').toUpperCase() !== 'DEBIT') return null;
      const externalId = String(data.idempotencyKey ?? data.id ?? data.txId ?? '');
      if (!externalId) return null;
      return {
        externalId,
        providerRef: `out:${data.id ?? externalId}`,
        type: 'PIX_OUT',
        status: mapTransferStatus(data.status),
        endToEndId: data.endToEndId != null ? String(data.endToEndId) : null,
        counterparty: null,
      };
    }

    return null;
  }

  // Formato legado BACEN — campo pix[] (cash-in)
  if (Array.isArray(payload.pix) && payload.pix.length > 0) {
    const entry = payload.pix[0] as Record<string, unknown>;
    const txid = String(entry.txid ?? '');
    if (!txid) return null;

    const externalId = extractExternalId(entry, txid);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(externalId);

    const pagador = entry.pagador as Record<string, unknown> | null | undefined;
    return {
      externalId,
      providerRef: `in:${txid}`,
      type: 'PIX_IN',
      status: 'paid',
      endToEndId: entry.endToEndId != null ? String(entry.endToEndId) : null,
      counterparty: pagador ? {
        name: pagador.nome != null ? String(pagador.nome) : null,
        document: (pagador.cpf ?? pagador.cnpj) != null ? String(pagador.cpf ?? pagador.cnpj) : null,
      } : null,
      needsProviderRefLookup: !isUuid,
    };
  }

  // Formato legado — cash-out com idempotencyKey
  const idempotencyKey = String(payload.idempotencyKey ?? '');
  if (idempotencyKey) {
    return {
      externalId: idempotencyKey,
      providerRef: `out:${idempotencyKey}`,
      type: 'PIX_OUT',
      status: mapStatusBacen(payload.status),
      endToEndId: payload.endToEndId != null ? String(payload.endToEndId) : null,
      counterparty: null,
    };
  }

  return null;
}
