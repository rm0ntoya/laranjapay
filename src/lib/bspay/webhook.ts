import { db } from "@/db/client";
import { processCobrancaWebhook } from "@/services/cobranca";
import { NotFoundError } from "@/lib/errors";

/**
 * Parser tolerante do webhook de cashin (PIX recebido) da BSPay.
 *
 * A BSPay documenta `{ requestBody: { transactionType: "RECEIVEPIX", external_id,
 * transactionId, status: "PAID", creditParty } }`, mas eventos reais aparecem como
 * `cashin.confirmed` e o envelope pode variar (`data`, top-level). Tentamos extrair
 * os campos de várias formas para não perder confirmação por diferença de formato.
 */
export interface BspayEvent {
  externalId: string;
  status: string;
  transactionId: string;
  contraparte?: string;
}

export function parseBspayEvent(rawBody: string): BspayEvent | null {
  let payload: Record<string, unknown> | null = null;
  try {
    payload = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;

  const inner = (payload.requestBody ?? payload.data ?? payload) as Record<string, unknown>;
  if (!inner || typeof inner !== "object") return null;

  const externalId = String(inner.external_id ?? inner.externalId ?? inner.reference ?? "");
  if (!externalId) return null;

  const transactionId = String(inner.transactionId ?? inner.transaction_id ?? inner.id ?? "");
  const statusRaw = String(inner.status ?? payload.event ?? payload.type ?? "");
  const party = (inner.creditParty ?? inner.payer ?? {}) as { name?: string };

  return { externalId, status: statusRaw, transactionId, contraparte: party.name };
}

/** Reconhece os vários rótulos que a BSPay usa para "pago". */
export function isPaidStatus(status: string): boolean {
  return /paid|confirmed|approved|completed|sucesso|success/i.test(status);
}

/**
 * Processa o corpo do webhook da BSPay (idempotente via processCobrancaWebhook).
 * Sempre responde 200 quando o request é autêntico — evita retries infinitos do provedor.
 */
export async function handleBspayWebhook(rawBody: string): Promise<Response> {
  const ev = parseBspayEvent(rawBody);
  // Log de diagnóstico (sem PII): aparece nos logs da função na Vercel.
  console.log("[bspay-webhook]", {
    parsed: !!ev,
    externalId: ev?.externalId,
    status: ev?.status,
    paid: ev ? isPaidStatus(ev.status) : false,
  });

  if (ev && ev.externalId) {
    try {
      await processCobrancaWebhook(db, {
        providerEventId: ev.transactionId || ev.externalId,
        externalId: ev.externalId,
        status: isPaidStatus(ev.status) ? "PAID" : ev.status,
        contraparte: ev.contraparte,
      });
    } catch (err) {
      // cobrança desconhecida (ex.: webhook de teste/retry) — ack mesmo assim.
      if (!(err instanceof NotFoundError)) throw err;
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
