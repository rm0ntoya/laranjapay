import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixProvider, PixKeyType } from '@/lib/payments/types';
import { transacoes, type Transacao } from '@/db/schema';
import { cashOut } from '@/domain/fee/fee-engine';
import { debitCashOut, completeCashOut, reverseCashOut, setCashOutProviderRef } from '@/services/ledger';
import { assertKycApproved } from '@/services/gating';
import { DomainError } from '@/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

const PIX_KEY_TYPE_MAP: Record<string, PixKeyType> = {
  cpf: 'CPF', cnpj: 'CNPJ', email: 'EMAIL', phone: 'PHONE', random: 'EVP',
};
const REQUIRE_RECIPIENT_DOC = new Set<PixKeyType>(['EMAIL', 'PHONE', 'EVP']);

export interface ApiCashoutInput {
  userId: string;
  apiAppId: string;
  externalId: string;
  amountCents: number;
  pixKey: string;
  keyType: string;
  recipientName: string;
  recipientDocument?: string;
  description?: string;
}

export interface ApiCashoutResult {
  transactionId: string;
  externalId: string;
  currency: string;
  amount: number;
  fee: number;
  status: string;
  createdAt: string;
}

export async function handleApiCashout(
  db: DB,
  pix: PixProvider,
  input: ApiCashoutInput,
): Promise<ApiCashoutResult> {
  await assertKycApproved(db, input.userId);

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor do cashout deve ser positivo', 'INVALID_AMOUNT');
  }
  if (!input.pixKey.trim()) throw new DomainError('chave PIX inválida', 'INVALID_PIX_KEY');
  if (!PIX_KEY_TYPES.has(input.keyType)) throw new DomainError('tipo de chave PIX inválido', 'INVALID_PIX_KEY');
  if (!input.recipientName.trim()) throw new DomainError('nome do destinatário obrigatório', 'MISSING_REQUIRED_FIELD');

  const { resolveFeeConfig } = await import('@/services/fee');
  const { fee } = await import('@/domain/fee/fee-engine');
  const feeCfg = await resolveFeeConfig(db, input.userId, pix.providerName);
  const { feeCents } = cashOut(input.amountCents, feeCfg.cashOut);
  const custoGatewayCents = fee(input.amountCents, feeCfg.supplierCashOut);

  // external_id prefixed with app to avoid collision with manual transfers
  const idempotencyKey = `api:${input.apiAppId}:${input.externalId}`;

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoGatewayCents,
    provider: pix.providerName,
    contraparte: input.recipientName,
    pixKey: input.pixKey.trim(),
    pixKeyType: input.keyType,
    recipientDocument: input.recipientDocument?.replace(/\D/g, '') || undefined,
  });

  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return toResult(tx, input.externalId, feeCents);
  }

  // Tag the transaction with api_app_id and external_id
  await db.update(transacoes)
    .set({ apiAppId: input.apiAppId, externalId: input.externalId })
    .where(eq(transacoes.id, transacaoId));

  const pixKeyType = PIX_KEY_TYPE_MAP[input.keyType];
  if (REQUIRE_RECIPIENT_DOC.has(pixKeyType) && !input.recipientDocument?.trim()) {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('CPF/CNPJ do recebedor é obrigatório para esse tipo de chave', 'RECIPIENT_DOC_REQUIRED');
  }

  let payment;
  try {
    payment = await pix.cashOut({
      amountCents: input.amountCents,
      externalId: transacaoId,
      pixKey: input.pixKey,
      pixKeyType,
      recipientName: input.recipientName,
      recipientDocument: input.recipientDocument?.replace(/\D/g, '') || undefined,
      description: input.description,
    });
  } catch {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('falha ao processar o pagamento — valor devolvido ao saldo', 'PAYMENT_PROVIDER_ERROR');
  }

  if (payment.status === 'paid') {
    await completeCashOut(db, transacaoId, payment.providerRef);
  } else if (payment.status === 'pending') {
    if (payment.providerRef) await setCashOutProviderRef(db, transacaoId, payment.providerRef);
  } else {
    await reverseCashOut(db, transacaoId);
    throw new DomainError(payment.failureReason ?? 'pagamento recusado', 'PAYMENT_REJECTED');
  }

  const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
  return toResult(tx, input.externalId, feeCents);
}

function toResult(tx: Transacao, externalId: string, feeCents: number): ApiCashoutResult {
  return {
    transactionId: tx.id,
    externalId,
    currency: 'BRL',
    amount: tx.valorBaseCents / 100,
    fee: feeCents / 100,
    status: tx.estado === 'completed' ? 'confirmed' : 'pending',
    createdAt: tx.createdAt.toISOString(),
  };
}
