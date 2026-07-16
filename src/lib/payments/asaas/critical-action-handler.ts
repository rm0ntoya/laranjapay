import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { db } from '@/db/client';
import { transacoes, temporaryPixKeys } from '@/db/schema';

/**
 * "Mecanismo de validação de saque via webhooks" (docs.asaas.com/docs/mecanismo-para-validacao-de-saque-via-webhooks).
 * Distinto do webhook de pagamentos (asaas.$token): a Asaas chama este endpoint de forma
 * SÍNCRONA ~5s após criar uma operação crítica (transferência/saque, e — na prática, apesar
 * de não documentado — também bloqueia DELETE /pix/addressKeys/:id com o mesmo erro
 * "autorização crítica habilitada") e espera receber {"status":"APPROVED"|"REFUSED"} na
 * MESMA resposta. Não responder (ou falhar 3x seguidas) cancela a operação automaticamente.
 */

type CriticalActionResult = { status: 'APPROVED' } | { status: 'REFUSED'; refuseReason: string };

const APPROVED: CriticalActionResult = { status: 'APPROVED' };
const refused = (refuseReason: string): CriticalActionResult => ({ status: 'REFUSED', refuseReason });

/** Tolerância de arredondamento reais->centavos (a Asaas manda `value` em ponto flutuante). */
function centsMatch(valueReais: unknown, expectedCents: number): boolean {
  if (typeof valueReais !== 'number' || !Number.isFinite(valueReais)) return false;
  return Math.abs(Math.round(valueReais * 100) - expectedCents) <= 1;
}

async function validateTransfer(dbConn: DB, transfer: Record<string, unknown>): Promise<CriticalActionResult> {
  const externalReference = typeof transfer.externalReference === 'string' ? transfer.externalReference : null;
  if (!externalReference) return refused('externalReference ausente — não é possível correlacionar com nossa transação');

  const [tx] = await dbConn.select({
    valorBaseCents: transacoes.valorBaseCents,
    estado: transacoes.estado,
    providerRef: transacoes.providerRef,
    pixKey: transacoes.pixKey,
  }).from(transacoes).where(eq(transacoes.id, externalReference));

  if (!tx) return refused('transação não encontrada no nosso sistema');
  if (tx.estado !== 'processing' && tx.estado !== 'completed') {
    return refused(`transação em estado inesperado (${tx.estado})`);
  }
  if (!centsMatch(transfer.value, tx.valorBaseCents)) {
    return refused('valor da transferência não confere com o registrado');
  }
  // Checagem de destino: o ponto inteiro desse mecanismo é que a API key sozinha não basta
  // pra autorizar — um invasor com a key poderia recriar/adulterar a transferência mantendo
  // o mesmo externalReference/valor mas redirecionando pra outra chave Pix. Sem essa checagem,
  // essa validação vira só "valor bate", que não fecha esse ataque.
  const destinationKey = typeof transfer.pixAddressKey === 'string' ? transfer.pixAddressKey : null;
  if (!destinationKey) return refused('pixAddressKey ausente no payload — não é possível validar o destino');
  if (!tx.pixKey || destinationKey !== tx.pixKey) {
    return refused('chave Pix de destino não confere com a registrada na transação');
  }
  return APPROVED;
}

/**
 * Exclusão de chave Pix temporária: tipo NÃO documentado pela Asaas nessa API (a doc só lista
 * TRANSFER/BILL/PIX_QR_CODE/MOBILE_PHONE_RECHARGE/PIX_REFUND), mas o mesmo bloqueio de
 * "autorização crítica" foi observado em produção num DELETE /pix/addressKeys/:id. Como o
 * shape exato do payload pra esse tipo é desconhecido até a Asaas realmente chamar, procura
 * de forma defensiva por qualquer `id` no corpo que bata com uma chave nossa aguardando exclusão
 * (status EXPIRING/DELETION_REQUESTED) — só essas, nunca uma chave ainda ASSIGNED/AVAILABLE.
 */
async function validatePossibleAddressKeyDeletion(dbConn: DB, body: Record<string, unknown>): Promise<CriticalActionResult | null> {
  const candidateIds = new Set<string>();
  const collect = (v: unknown) => {
    if (typeof v === 'string' && v.length > 0) candidateIds.add(v);
    else if (v && typeof v === 'object') {
      for (const val of Object.values(v as Record<string, unknown>)) {
        if (typeof val === 'string') candidateIds.add(val);
      }
    }
  };
  for (const val of Object.values(body)) collect(val);
  if (candidateIds.size === 0) return null;

  for (const id of candidateIds) {
    const [key] = await dbConn.select({ id: temporaryPixKeys.id, status: temporaryPixKeys.status })
      .from(temporaryPixKeys)
      .where(and(eq(temporaryPixKeys.providerKeyId, id)));
    if (key && (key.status === 'EXPIRING' || key.status === 'DELETION_REQUESTED')) {
      // Correlação mais fraca que a de TRANSFER (não valida "type", só o id) — vale log
      // pra auditoria, já que é o caminho de aprovação menos verificado deste handler.
      console.warn('[asaas-critical-action] aprovado via correlação de temporary_pix_keys.provider_key_id', {
        providerKeyId: id, keyId: key.id, status: key.status,
      });
      return APPROVED;
    }
  }
  return null;
}

export async function handleAsaasCriticalAction(rawBody: string, dbConn: DB = db): Promise<Response> {
  // Tudo dentro de um único try/catch, deliberadamente: a Asaas cancela a operação
  // automaticamente após 3 falhas (não-2xx) consecutivas, então qualquer erro inesperado
  // (JSON malformado, falha de DB, etc.) deve degradar pra REFUSED — nunca deixar uma
  // exceção escapar como 500 pra esse endpoint específico.
  try {
    const body = JSON.parse(rawBody) as Record<string, unknown>;
    const type = typeof body.type === 'string' ? body.type : '';

    if (type === 'TRANSFER') {
      const transfer = (body.transfer ?? {}) as Record<string, unknown>;
      return respond(await validateTransfer(dbConn, transfer));
    }

    // BILL/PIX_QR_CODE/MOBILE_PHONE_RECHARGE/PIX_REFUND: não originamos nenhuma dessas
    // operações hoje — qualquer ocorrência é inesperada. Antes de recusar, tenta reconhecer
    // como exclusão de chave Pix temporária (tipo não documentado, ver acima).
    const asKeyDeletion = await validatePossibleAddressKeyDeletion(dbConn, body);
    if (asKeyDeletion) return respond(asKeyDeletion);

    return respond(refused(`tipo de operação não reconhecido pelo sistema: ${type || '(vazio)'}`));
  } catch (err) {
    console.error('[asaas-critical-action] erro inesperado — recusando por segurança', String(err));
    return respond(refused('erro interno ao validar a operação'));
  }
}

function respond(result: CriticalActionResult): Response {
  return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
}
