import { createEfiHttp } from './http';
import type { EfiConfig } from './config';

/**
 * Envio de Pix (cash-out real — dinheiro saindo) via Efí.
 *
 * Endpoint (convenção pública Efí/Gerencianet, MESMA ressalva de doc dos paths de EVP —
 * não confirmável no site JS-rendered): PUT /v3/gn/pix/:idEnvio, corpo:
 *   { "valor": "<reais decimais>", "pagador": { "chave": "<EVP própria>" },
 *     "favorecido": { "chavePix": "<chave destino>" } }
 *
 * `idEnvio` é um identificador único gerado pelo CLIENTE (1-35 chars alfanuméricos), que
 * serve de idempotência do lado da Efí: reenviar o MESMO idEnvio não dispara um segundo Pix,
 * a Efí devolve o envio já existente. Por isso ele é DERIVADO deterministicamente do id da
 * transação interna (ver deriveIdEnvio) — nunca aleatório por tentativa — pra que um retry de
 * rede (mesma transação) não pague duas vezes.
 *
 * Se o path estiver errado, a PRIMEIRA chamada real falha com HTTP claro da Efí (corpo
 * propagado verbatim por createEfiHttp), nunca silenciosamente.
 */

export interface EfiSendPixInput {
  /** Identificador único e determinístico desta tentativa de envio (idempotência Efí). */
  idEnvio: string;
  /** Valor em CENTAVOS inteiros — convertido pra string decimal de reais no corpo. */
  amountCents: number;
  /** Chave EVP própria da plataforma que paga (conta Efí). */
  payerKey: string;
  /** Chave Pix de destino (do favorecido). */
  destinationKey: string;
}

export interface EfiSendPixResult {
  /** idEnvio ecoado pela Efí (ou o enviado, como fallback). */
  idEnvio: string;
  /** EndToEndId do Pix quando a Efí já o devolve. */
  e2eId: string | null;
  /** Status cru da Efí (ex. EM_PROCESSAMENTO / REALIZADO / …). */
  status: string | null;
}

export interface EfiSendPixClient {
  sendPix(i: EfiSendPixInput): Promise<EfiSendPixResult>;
}

/** idEnvio determinístico a partir do id interno da transação: só [A-Za-z0-9], 1-35 chars.
 *  Um UUID (32 hex sem hífens) cabe em 35. Estável entre retries da MESMA transação. */
export function deriveIdEnvio(transacaoId: string): string {
  const cleaned = transacaoId.replace(/[^A-Za-z0-9]/g, '');
  return cleaned.slice(0, 35) || 'efi';
}

/** Converte centavos inteiros -> string decimal de reais com 2 casas ("5000" -> "50.00"). */
function centsToReaisString(amountCents: number): string {
  return (amountCents / 100).toFixed(2);
}

export function createEfiSendPix(cfg: EfiConfig): EfiSendPixClient {
  const http = createEfiHttp(cfg);
  return {
    async sendPix(input) {
      if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
        throw new Error('efi: valor de envio inválido');
      }
      if (!input.payerKey) throw new Error('efi: chave do pagador (EVP própria) ausente');
      if (!input.destinationKey) throw new Error('efi: chave de destino ausente');

      const json = await http.put(`/v3/gn/pix/${encodeURIComponent(input.idEnvio)}`, {
        valor: centsToReaisString(input.amountCents),
        pagador: { chave: input.payerKey },
        favorecido: { chavePix: input.destinationKey },
      });

      const idEnvio = json.idEnvio != null ? String(json.idEnvio) : input.idEnvio;
      const e2eId = json.e2eId != null ? String(json.e2eId)
        : json.endToEndId != null ? String(json.endToEndId) : null;
      const status = json.status != null ? String(json.status) : null;
      return { idEnvio, e2eId, status };
    },
  };
}
