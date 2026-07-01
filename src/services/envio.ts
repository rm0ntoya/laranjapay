import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixProvider, PixKeyType } from '@/lib/payments/types';
import { transacoes, type Transacao } from '@/db/schema';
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
