import { createEfiHttp } from './http';
import type { EfiConfig } from './config';

export interface EfiEvpKey {
  /** A chave EVP (UUID) que a Efí devolve — é o identificador E a própria chave Pix. */
  key: string;
}

export interface EfiAddressKeysClient {
  /** POST /v2/gn/evp (corpo vazio) → { chave }. Registra o webhook logo em seguida. */
  create(): Promise<EfiEvpKey>;
  /** DELETE /v2/gn/evp/:chave. */
  delete(key: string): Promise<void>;
}

export interface EfiAddressKeysConfig extends EfiConfig {
  /**
   * URL do webhook desta app pra registrar por chave (PUT /v2/webhook/:chave). Sem ela,
   * pagamentos pra chave não chegam no nosso webhook. Construída pelo instance.ts como
   * `${APP_URL}/api/webhook/efi/<token>` (Task B).
   */
  webhookUrl?: string;
}

/**
 * Cliente de chaves EVP da Efí, espelhando o contrato mínimo do AsaasAddressKeysClient
 * (create/delete) de que o pool precisa. get/list foram omitidos de propósito: seus paths
 * exatos na Efí não foram confirmados via doc e o pool não os exige ainda.
 *
 * ATENÇÃO: os paths /v2/gn/evp (create/delete) e /v2/webhook/:chave (registro) seguem a
 * convenção pública histórica da Efí/Gerencianet, MAS não foram confirmados na doc oficial
 * (site JS-rendered) — só os escopos gn.pix.evp.read/write e o payload de webhook foram.
 * Se um path estiver errado, a PRIMEIRA chamada real falha com um HTTP claro da Efí (o
 * corpo de erro é propagado verbatim pelo createEfiHttp), nunca silenciosamente.
 */
export function createEfiAddressKeys(cfg: EfiAddressKeysConfig): EfiAddressKeysClient {
  const http = createEfiHttp(cfg);
  return {
    async create() {
      const json = await http.post('/v2/gn/evp', {});
      const key = String(json.chave ?? '');
      if (!key) throw new Error('efi: POST /v2/gn/evp sem chave na resposta');
      // Registra qual webhook recebe pagamentos desta chave. Se falhar, propaga o erro —
      // uma chave sem webhook registrado receberia Pix que nunca chegaria pra nós.
      if (cfg.webhookUrl) {
        await http.put(`/v2/webhook/${encodeURIComponent(key)}`, { webhookUrl: cfg.webhookUrl });
      }
      return { key };
    },

    async delete(key) {
      await http.del(`/v2/gn/evp/${encodeURIComponent(key)}`);
    },
  };
}
