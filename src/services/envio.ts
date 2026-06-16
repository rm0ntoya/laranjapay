import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { transacoes, type Transacao } from '@/db/schema';
import { assertKycApproved } from '@/services/gating';
import { verifySecurityKey } from '@/services/security-key';
import { cashOut } from '@/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/domain/fee/fee-config';
import { debitCashOut, completeCashOut, reverseCashOut, setCashOutBspayRef } from '@/services/ledger';
import { DomainError, SecurityKeyError } from '@/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export interface CriarEnvioInput {
  userId: string;
  amountCents: number;
  pixKey: string;
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  recipientName: string;
  securityKey: string;
  idempotencyKey: string;
}

export interface EnvioResult {
  transacaoId: string;
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
  status: Transacao['estado'];
  bspayRef?: string;
}

export async function criarEnvio(db: DB, bspay: BspayClient, input: CriarEnvioInput): Promise<EnvioResult> {
  await assertKycApproved(db, input.userId);

  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor do envio deve ser positivo', 'INVALID_AMOUNT');
  }
  if (!input.pixKey.trim() || !input.recipientName.trim() || !PIX_KEY_TYPES.has(input.pixKeyType)) {
    throw new DomainError('destinatário inválido', 'INVALID_RECIPIENT');
  }

  const ok = await verifySecurityKey(db, input.userId, input.securityKey);
  if (!ok) throw new SecurityKeyError();

  const { feeCents, totalDebitCents } = cashOut(input.amountCents, DEFAULT_FEE_CONFIG.cashOut);

  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoBspayCents: 0,
    contraparte: input.recipientName,
  });

  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return {
      transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents,
      status: tx.estado, bspayRef: tx.bspayRef ?? undefined,
    };
  }

  let payment;
  try {
    payment = await bspay.makePayment({
      amountCents: input.amountCents,
      externalId: transacaoId,
      creditParty: { pixKey: input.pixKey, pixKeyType: input.pixKeyType, name: input.recipientName },
    });
  } catch (err) {
    const causa = (err as { cause?: { code?: unknown; message?: unknown } })?.cause;
    const diag = String((causa as { code?: unknown })?.code ?? (causa as { message?: unknown })?.message ?? causa ?? err);
    console.error('[envio] makePayment falhou', { transacaoId, erro: String(err), causa: String(causa ?? '') });
    await reverseCashOut(db, transacaoId);
    // DIAGNÓSTICO TEMPORÁRIO: inclui a causa na mensagem pra depurar o proxy.
    throw new DomainError(`falha ao comunicar com o provedor de pagamento — valor devolvido ao saldo [diag: ${diag}]`, 'PAYMENT_PROVIDER_ERROR');
  }

  if (payment.status === 'accepted') {
    await completeCashOut(db, transacaoId, payment.bspayRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: 'completed', bspayRef: payment.bspayRef };
  } else if (payment.status === 'pending') {
    // liquidação assíncrona — saldo já debitado (estado 'processing'); webhook cashout.confirmed/failed conclui
    if (payment.bspayRef) await setCashOutBspayRef(db, transacaoId, payment.bspayRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: 'processing', bspayRef: payment.bspayRef };
  } else if (payment.status === 'rejected') {
    await reverseCashOut(db, transacaoId);
    throw new DomainError('pagamento recusado pela bspay — valor devolvido ao saldo', 'PAYMENT_REJECTED');
  }

  // status desconhecido retornado pelo provedor — não assumir sucesso nem reverter automaticamente
  throw new DomainError('status de pagamento desconhecido retornado pelo provedor', 'PAYMENT_UNKNOWN_STATUS');
}
