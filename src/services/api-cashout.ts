import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { transacoes, type Transacao } from '@/db/schema';
import { cashOut } from '@/domain/fee/fee-engine';
import { debitCashOut, completeCashOut, reverseCashOut, setCashOutBspayRef } from '@/services/ledger';
import { assertKycApproved } from '@/services/gating';
import { DomainError } from '@/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export interface ApiCashoutInput {
  userId: string;
  apiAppId: string;
  externalId: string;
  amountCents: number;
  pixKey: string;
  keyType: string;
  recipientName: string;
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
  bspay: BspayClient,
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
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents } = cashOut(input.amountCents, feeCfg.cashOut);
  const custoBspayCents = fee(input.amountCents, feeCfg.supplierCashOut);

  // external_id prefixed with app to avoid collision with manual transfers
  const idempotencyKey = `api:${input.apiAppId}:${input.externalId}`;

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoBspayCents,
    contraparte: input.recipientName,
  });

  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return toResult(tx, input.externalId, feeCents);
  }

  // Tag the transaction with api_app_id and external_id
  await db.update(transacoes)
    .set({ apiAppId: input.apiAppId, externalId: input.externalId })
    .where(eq(transacoes.id, transacaoId));

  let payment;
  try {
    payment = await bspay.makePayment({
      amountCents: input.amountCents,
      externalId: transacaoId,
      creditParty: {
        pixKey: input.pixKey,
        pixKeyType: input.keyType as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random',
        name: input.recipientName,
      },
    });
  } catch {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('falha ao processar o pagamento — valor devolvido ao saldo', 'PAYMENT_PROVIDER_ERROR');
  }

  if (payment.status === 'accepted') {
    await completeCashOut(db, transacaoId, payment.bspayRef);
  } else if (payment.status === 'pending') {
    if (payment.bspayRef) await setCashOutBspayRef(db, transacaoId, payment.bspayRef);
  } else {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('pagamento recusado', 'PAYMENT_REJECTED');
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
