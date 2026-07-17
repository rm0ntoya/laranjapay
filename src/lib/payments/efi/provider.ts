import type {
  PixProvider, CashInInput, CashInResult, CashOutInput, CashOutResult,
  BalanceResult, DecodeResult, ProviderTx, TxStatus,
} from '../types';
import { DomainError } from '@/lib/errors';
import type { EfiConfig } from './config';
import { createEfiSendPix, deriveIdEnvio, type EfiSendPixClient } from './send-pix';

/**
 * Adapter `PixProvider` da Efí, escopo ESTREITO por design.
 *
 * O modelo da Efí nesta feature é chave Pix temporária: "gera uma EVP e credita o que
 * chegar nela" (cash-in tratado pelo WEBHOOK, não por criação de cobrança). Logo:
 *  - cashOut: ÚNICO caminho que move dinheiro de verdade daqui — envia Pix via Efí (send-pix).
 *  - cashIn/getBalance/decode/getTransaction: NÃO mapeiam pro modelo de chave temporária.
 *    Lançam DomainError claro em vez de fingir sucesso (o cash-in real da Efí entra pelo
 *    webhook → efi-pix-key-credit, nunca por este método).
 *
 * A ordem/rollback do cash-out NÃO vive aqui: `criarEnvio` (services/envio.ts) debita o
 * ledger ANTES de chamar este cashOut e estorna (reverseCashOut) se ele lançar — exatamente
 * como para onlyup/ggpix/asaas. Este adapter só fala com a Efí; a semântica de dinheiro é a
 * genérica já existente.
 */
export interface EfiProviderConfig extends EfiConfig {
  /** Chave EVP própria da plataforma (conta Efí) que PAGA os cash-outs. Sem ela, não há como enviar. */
  payerKey: string;
  /** Injetável em teste — substitui o client send-pix real. */
  sendPixClient?: EfiSendPixClient;
}

/** Mapeia o status cru da Efí pro TxStatus do domínio. Conservador: só REALIZADO é 'paid';
 *  falhas explícitas viram 'failed'; qualquer outra coisa (em processamento, desconhecido) é
 *  'pending' — o Pix foi ACEITO (HTTP 2xx), liquida de forma assíncrona, e o saldo já está
 *  debitado em 'processing' aguardando conciliação/webhook. Nunca assume sucesso indevido. */
function mapEfiStatus(status: string | null): TxStatus {
  const s = (status ?? '').toUpperCase();
  if (s === 'REALIZADO' || s === 'CONCLUIDA' || s === 'CONCLUÍDA') return 'paid';
  if (s === 'NAO_REALIZADO' || s === 'DEVOLVIDO' || s === 'REJEITADO' || s === 'CANCELADO') return 'failed';
  return 'pending';
}

const NOT_SUPPORTED = 'Efí não gera cobrança direta — só chave PIX temporária (cash-in via webhook)';

export function createEfiProvider(cfg: EfiProviderConfig): PixProvider {
  const sendPix = cfg.sendPixClient ?? createEfiSendPix(cfg);
  return {
    providerName: 'efi',

    async cashIn(_i: CashInInput): Promise<CashInResult> {
      throw new DomainError(NOT_SUPPORTED, 'EFI_NO_DIRECT_CHARGE');
    },

    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      if (!cfg.payerKey) {
        throw new DomainError('chave Pix pagadora da Efí não configurada', 'EFI_PAYER_KEY_MISSING');
      }
      // idEnvio determinístico a partir do externalId (= id da transação interna, estável
      // entre retries da MESMA transação): reenvio de rede não paga 2x — a Efí reconhece o
      // mesmo idEnvio como o mesmo Pix.
      const idEnvio = deriveIdEnvio(input.externalId);
      const r = await sendPix.sendPix({
        idEnvio,
        amountCents: input.amountCents,
        payerKey: cfg.payerKey,
        destinationKey: input.pixKey,
      });
      return {
        providerRef: r.e2eId ?? r.idEnvio,
        status: mapEfiStatus(r.status),
      };
    },

    async getBalance(): Promise<BalanceResult> {
      throw new DomainError(NOT_SUPPORTED, 'EFI_NO_DIRECT_CHARGE');
    },
    async decode(_copyPaste: string): Promise<DecodeResult> {
      throw new DomainError(NOT_SUPPORTED, 'EFI_NO_DIRECT_CHARGE');
    },
    async getTransaction(_providerRef: string): Promise<ProviderTx> {
      throw new DomainError(NOT_SUPPORTED, 'EFI_NO_DIRECT_CHARGE');
    },
  };
}
