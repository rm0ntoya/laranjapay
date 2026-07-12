import { and, eq, notInArray } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixProvider, PixKeyType } from '@/lib/payments/types';
import { transacoes, ledgerEntries, type Transacao } from '@/db/schema';
import { assertKycApproved } from '@/services/gating';
import { verifySecurityKey } from '@/services/security-key';
import { cashOut } from '@/domain/fee/fee-engine';
import { debitCashOut, completeCashOut, reverseCashOut, setCashOutProviderRef } from '@/services/ledger';
import { DomainError, SecurityKeyError } from '@/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

// chaves do app (lowercase) -> tipos do GGPix (uppercase). 'random' = chave aleatória (EVP).
const PIX_KEY_TYPE_MAP: Record<CriarEnvioInput['pixKeyType'], PixKeyType> = {
  cpf: 'CPF', cnpj: 'CNPJ', email: 'EMAIL', phone: 'PHONE', random: 'EVP',
};
// GGPix exige documento do recebedor quando a chave não carrega o CPF/CNPJ embutido.
const REQUIRE_RECIPIENT_DOC = new Set<PixKeyType>(['EMAIL', 'PHONE', 'EVP']);

export interface CriarEnvioInput {
  userId: string;
  amountCents: number;
  pixKey: string;
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  recipientName: string;
  recipientDocument?: string;
  securityKey: string;
  idempotencyKey: string;
}

export interface EnvioResult {
  transacaoId: string;
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
  status: Transacao['estado'];
  providerRef?: string;
}

export async function criarEnvio(db: DB, pix: PixProvider, input: CriarEnvioInput): Promise<EnvioResult> {
  await assertKycApproved(db, input.userId);

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor do envio deve ser positivo', 'INVALID_AMOUNT');
  }
  if (!input.pixKey.trim() || !input.recipientName.trim() || !PIX_KEY_TYPES.has(input.pixKeyType)) {
    throw new DomainError('destinatário inválido', 'INVALID_RECIPIENT');
  }

  const ok = await verifySecurityKey(db, input.userId, input.securityKey);
  if (!ok) throw new SecurityKeyError();

  const { resolveFeeConfig } = await import('@/services/fee');
  const { fee } = await import('@/domain/fee/fee-engine');
  const feeCfg = await resolveFeeConfig(db, input.userId, pix.providerName);
  const { feeCents, totalDebitCents } = cashOut(input.amountCents, feeCfg.cashOut);
  const custoGatewayCents = fee(input.amountCents, feeCfg.supplierCashOut);

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoGatewayCents,
    provider: pix.providerName,
    contraparte: input.recipientName,
    pixKey: input.pixKey.trim(),
    pixKeyType: input.pixKeyType,
    recipientDocument: input.recipientDocument?.replace(/\D/g, '') || undefined,
  });

  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return {
      transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents,
      status: tx.estado, providerRef: tx.providerRef ?? undefined,
    };
  }

  const pixKeyType = PIX_KEY_TYPE_MAP[input.pixKeyType];
  if (REQUIRE_RECIPIENT_DOC.has(pixKeyType) && !input.recipientDocument?.trim()) {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('CPF/CNPJ do recebedor é obrigatório para esse tipo de chave', 'RECIPIENT_DOC_REQUIRED');
  }

  // Quando a chave em si É o CPF/CNPJ, ela já carrega o documento — deriva se não veio explícito.
  const isDocKeyType = input.pixKeyType === 'cpf' || input.pixKeyType === 'cnpj';
  const recipientDocument = input.recipientDocument?.replace(/\D/g, '')
    || (isDocKeyType ? input.pixKey.replace(/\D/g, '') : undefined) || undefined;

  let payment;
  try {
    payment = await pix.cashOut({
      amountCents: input.amountCents,
      externalId: transacaoId,
      pixKey: input.pixKey,
      pixKeyType,
      recipientName: input.recipientName,
      recipientDocument,
    });
  } catch (err) {
    const c = (err as { cause?: unknown })?.cause;
    console.error('[envio] cashOut falhou', { transacaoId, erro: String(err), causa: String(c ?? '') });
    await reverseCashOut(db, transacaoId);
    throw new DomainError('falha ao comunicar com o provedor de pagamento — valor devolvido ao saldo', 'PAYMENT_PROVIDER_ERROR');
  }

  if (payment.status === 'paid') {
    await completeCashOut(db, transacaoId, payment.providerRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: 'completed', providerRef: payment.providerRef };
  } else if (payment.status === 'pending') {
    // liquidação assíncrona — saldo já debitado (estado 'processing'); webhook PIX_OUT conclui
    if (payment.providerRef) await setCashOutProviderRef(db, transacaoId, payment.providerRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: 'processing', providerRef: payment.providerRef };
  } else if (payment.status === 'failed' || payment.status === 'canceled') {
    await reverseCashOut(db, transacaoId);
    throw new DomainError(payment.failureReason ?? 'pagamento recusado pelo provedor — valor devolvido ao saldo', 'PAYMENT_REJECTED');
  }

  // status desconhecido retornado pelo provedor — não assumir sucesso nem reverter automaticamente
  throw new DomainError('status de pagamento desconhecido retornado pelo provedor', 'PAYMENT_UNKNOWN_STATUS');
}

export interface RetryEnvioAdminInput {
  transacaoId: string;
  adminUserId: string;
  /** Gerada pelo caller a cada clique — protege duplo-submit do MESMO clique. */
  idempotencyKey: string;
}

/**
 * "Tentar novamente" do admin: reenviaa um cash-out que FALHOU, com o mesmo destino e os
 * MESMOS valores da transação original (não recalcula taxa — "mesmas configurações").
 * Segurança de dinheiro:
 *  - só transações failed/rejected E estornadas (dinheiro já voltou ao saldo);
 *  - trava anti-duplicata: um failed só pode ter UMA retentativa não-falha (retry_of);
 *  - o débito novo passa pelo debitCashOut normal (saldo/limite diário valem de novo).
 * Sem securityKey/KYC do usuário: ação administrativa auditada em audit_log.
 */
export async function retryEnvioAdmin(db: DB, pix: PixProvider, input: RetryEnvioAdminInput): Promise<EnvioResult> {
  const [orig] = await db.select().from(transacoes).where(eq(transacoes.id, input.transacaoId));
  if (!orig) throw new DomainError('transação não encontrada', 'NOT_FOUND');
  if (orig.direcao !== 'cash_out') throw new DomainError('só envios (cash-out) podem ser retentados', 'INVALID_STATE');
  if (orig.estado !== 'failed' && orig.estado !== 'rejected') {
    throw new DomainError('só transações que falharam podem ser retentadas', 'INVALID_STATE');
  }
  // Evidência direta de que o dinheiro voltou ao saldo: entry 'estorno' no ledger
  // (reverseCashOut grava atomicamente junto com o failed; a flag transacoes.estornada
  // pertence ao fluxo de estorno manual do admin, não a este).
  const [estorno] = await db.select({ id: ledgerEntries.id })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.transacaoId, orig.id), eq(ledgerEntries.categoria, 'estorno')));
  if (!estorno) {
    throw new DomainError('transação falhou mas o valor ainda não foi estornado — não é seguro reenviar', 'NOT_REVERSED');
  }
  if (!orig.pixKey || !orig.pixKeyType) {
    throw new DomainError('transação antiga sem dados do destino gravados — refaça o envio manualmente', 'NO_RETRY_DATA');
  }
  if (pix.providerName !== orig.provider) {
    throw new DomainError('provedor do retry difere do original', 'INVALID_STATE');
  }

  // Trava anti-duplicata: alguma retentativa desta transação ainda viva (ou concluída)?
  const [retryVivo] = await db.select({ id: transacoes.id, estado: transacoes.estado })
    .from(transacoes)
    .where(and(eq(transacoes.retryOf, orig.id), notInArray(transacoes.estado, ['failed', 'rejected'])));
  if (retryVivo) {
    throw new DomainError('esta transação já tem uma retentativa em andamento ou concluída', 'ALREADY_RETRIED');
  }

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: orig.userId,
    idempotencyKey: input.idempotencyKey,
    amountCents: orig.valorBaseCents,
    taxaCents: orig.taxaCents,
    custoGatewayCents: orig.custoGatewayCents,
    provider: orig.provider as PixProvider['providerName'],
    contraparte: orig.contraparte ?? undefined,
    pixKey: orig.pixKey,
    pixKeyType: orig.pixKeyType,
    recipientDocument: orig.recipientDocument ?? undefined,
    retryOf: orig.id,
  });

  const totalDebitCents = orig.valorBaseCents + orig.taxaCents;
  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return {
      transacaoId, amountCents: orig.valorBaseCents, feeCents: orig.taxaCents, totalDebitCents,
      status: tx.estado, providerRef: tx.providerRef ?? undefined,
    };
  }

  try {
    const { adminAudit } = await import('@/services/admin/access');
    await adminAudit(db, {
      actorUserId: input.adminUserId,
      action: 'admin.envio.retry',
      resource: `transacao:${orig.id}->${transacaoId}`,
      result: 'success',
    });
  } catch (e) {
    console.error('[envio] audit do retry falhou (segue)', e);
  }

  const pixKeyType = PIX_KEY_TYPE_MAP[orig.pixKeyType as CriarEnvioInput['pixKeyType']] ?? 'random';
  let payment;
  try {
    payment = await pix.cashOut({
      amountCents: orig.valorBaseCents,
      externalId: transacaoId,
      pixKey: orig.pixKey,
      pixKeyType,
      recipientName: orig.contraparte ?? 'Destinatário',
      recipientDocument: orig.recipientDocument ?? undefined,
    });
  } catch (err) {
    console.error('[envio] retry cashOut falhou', { transacaoId, retryOf: orig.id, erro: String(err) });
    await reverseCashOut(db, transacaoId);
    throw new DomainError('falha ao comunicar com o provedor — valor devolvido ao saldo', 'PAYMENT_PROVIDER_ERROR');
  }

  if (payment.status === 'paid') {
    await completeCashOut(db, transacaoId, payment.providerRef);
    return { transacaoId, amountCents: orig.valorBaseCents, feeCents: orig.taxaCents, totalDebitCents, status: 'completed', providerRef: payment.providerRef };
  } else if (payment.status === 'pending') {
    if (payment.providerRef) await setCashOutProviderRef(db, transacaoId, payment.providerRef);
    return { transacaoId, amountCents: orig.valorBaseCents, feeCents: orig.taxaCents, totalDebitCents, status: 'processing', providerRef: payment.providerRef };
  } else if (payment.status === 'failed' || payment.status === 'canceled') {
    await reverseCashOut(db, transacaoId);
    throw new DomainError(payment.failureReason ?? 'pagamento recusado pelo provedor — valor devolvido ao saldo', 'PAYMENT_REJECTED');
  }
  throw new DomainError('status de pagamento desconhecido retornado pelo provedor', 'PAYMENT_UNKNOWN_STATUS');
}
