/**
 * Parse puro do payload de webhook da Efí (confirmado via doc oficial):
 *   { "pix": [ { endToEndId, txid, chave, valor, horario, infoPagador } ] }
 *
 * `valor` é uma STRING DECIMAL em reais (ex. "0.01"), NÃO centavos — convertida via
 * Math.round(Number(valor) * 100). Esta função não tem efeitos colaterais nem toca banco:
 * só normaliza o payload pra o handler (Task B) processar/deduplicar/creditar.
 */

export interface EfiWebhookPixEntry {
  endToEndId: string;
  txid: string;
  /** A chave EVP que recebeu o pagamento. */
  chave: string;
  /** Valor em CENTAVOS (convertido da string decimal em reais da Efí). */
  amountCents: number;
  /** ISO string do horário do Pix, quando presente. */
  horario: string | null;
  /** Texto livre do pagador (não é dado estruturado de KYC), quando presente. */
  infoPagador: string | null;
  /** Entrada crua original, pra guardar em raw_transaction. */
  raw: Record<string, unknown>;
}

function parseAmountCents(valor: unknown): number {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

/**
 * Extrai as entradas de Pix de um corpo bruto de webhook da Efí. Nunca lança: corpo
 * inválido/sem `pix` → array vazio (o handler sempre responde 200 e trata internamente).
 */
export function parseEfiWebhook(rawBody: string): EfiWebhookPixEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return [];
  }
  const pix = (parsed as { pix?: unknown })?.pix;
  if (!Array.isArray(pix)) return [];

  const out: EfiWebhookPixEntry[] = [];
  for (const item of pix) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const endToEndId = o.endToEndId != null ? String(o.endToEndId) : '';
    const txid = o.txid != null ? String(o.txid) : '';
    const chave = o.chave != null ? String(o.chave) : '';
    // Sem endToEndId nem txid não há como deduplicar — descarta.
    if (!endToEndId && !txid) continue;
    out.push({
      endToEndId,
      txid,
      chave,
      amountCents: parseAmountCents(o.valor),
      horario: o.horario != null ? String(o.horario) : null,
      infoPagador: o.infoPagador != null ? String(o.infoPagador) : null,
      raw: o,
    });
  }
  return out;
}
