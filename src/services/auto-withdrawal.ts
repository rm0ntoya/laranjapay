import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixProvider, PixKeyType } from '@/lib/payments/types';
import { autoWithdrawalConfig, users } from '@/db/schema';
import { cashOut as cashOutFee, aMax } from '@/domain/fee/fee-engine';
import { getSaldoPorCarteira, debitCashOut, completeCashOut, reverseCashOut, setCashOutProviderRef } from '@/services/ledger';
import { DomainError } from '@/lib/errors';

const PIX_KEY_TYPE_MAP: Record<string, PixKeyType> = {
  cpf: 'CPF', cnpj: 'CNPJ', email: 'EMAIL', phone: 'PHONE', random: 'EVP',
};
const REQUIRE_DOC = new Set<PixKeyType>(['EMAIL', 'PHONE', 'EVP']);
const MIN_SWEEP_CENTS = 100; // não dispara sweep abaixo do mínimo do GGPix

export interface AutoWithdrawalInput {
  enabled: boolean;
  thresholdCents: number;
  pixKey: string;
  pixKeyType: string;
  recipientName: string;
  recipientDocument?: string;
}

export async function getAutoWithdrawal(db: DB, userId: string) {
  const [row] = await db.select().from(autoWithdrawalConfig).where(eq(autoWithdrawalConfig.userId, userId));
  return row ?? null;
}

export async function saveAutoWithdrawal(db: DB, userId: string, input: AutoWithdrawalInput): Promise<void> {
  if (input.enabled) {
    if (!Number.isInteger(input.thresholdCents) || input.thresholdCents < MIN_SWEEP_CENTS) {
      throw new DomainError('limite (gatilho) inválido', 'INVALID_THRESHOLD');
    }
    if (!input.pixKey.trim() || !input.recipientName.trim()) {
      throw new DomainError('chave PIX e nome do recebedor são obrigatórios', 'INVALID_RECIPIENT');
    }
    const keyType = PIX_KEY_TYPE_MAP[input.pixKeyType];
    if (!keyType) throw new DomainError('tipo de chave PIX inválido', 'INVALID_PIX_KEY');
    if (REQUIRE_DOC.has(keyType) && !input.recipientDocument?.trim()) {
      throw new DomainError('CPF/CNPJ do recebedor é obrigatório para esse tipo de chave', 'RECIPIENT_DOC_REQUIRED');
    }
  }
  const values = {
    userId,
    enabled: input.enabled,
    thresholdCents: input.thresholdCents,
    pixKey: input.pixKey.trim(),
    pixKeyType: input.pixKeyType,
    recipientName: input.recipientName.trim(),
    recipientDocument: input.recipientDocument?.replace(/\D/g, '') || null,
    updatedAt: new Date(),
  };
  await db.insert(autoWithdrawalConfig).values(values)
    .onConflictDoUpdate({ target: autoWithdrawalConfig.userId, set: values });
}

/**
 * Dispara o saque automático se a regra estiver ativa e o saldo >= gatilho.
 * BEST-EFFORT: nunca lança (chamado após confirmar cash-in; não pode derrubar o webhook).
 * Varre o saldo disponível (máximo enviável após taxa). Sem PIN/2FA — pré-autorizado pela regra.
 */
export async function maybeAutoWithdraw(db: DB, pix: PixProvider, userId: string): Promise<void> {
  try {
    const cfg = await getAutoWithdrawal(db, userId);
    if (!cfg || !cfg.enabled) return;

    const [u] = await db.select({ kyc: users.kycStatus }).from(users).where(eq(users.id, userId));
    if (u?.kyc !== 'approved') return; // exige KYC aprovado, igual saque manual

    // Varre só o saldo DA CARTEIRA do provedor que disparou o webhook — nunca o saldo
    // combinado das duas carteiras, senão o sweep é dimensionado maior do que essa
    // carteira específica realmente tem (debitCashOut então rejeita por saldo insuficiente
    // mesmo com saldo total de sobra na outra carteira).
    const porCarteira = await getSaldoPorCarteira(db, userId);
    const saldo = porCarteira[pix.providerName];
    if (saldo < cfg.thresholdCents) return;

    const { resolveFeeConfig } = await import('@/services/fee');
    const feeCfg = await resolveFeeConfig(db, userId);
    const amountCents = aMax(saldo, feeCfg.cashOut); // maior A tal que A + taxa(A) <= saldo
    if (amountCents < MIN_SWEEP_CENTS) return;

    const { feeCents } = cashOutFee(amountCents, feeCfg.cashOut);
    const pixKeyType = PIX_KEY_TYPE_MAP[cfg.pixKeyType] ?? 'EVP';
    const idempotencyKey = `auto:${userId}:${Date.now()}`;

    const { transacaoId, duplicate } = await debitCashOut(db, {
      userId,
      idempotencyKey,
      amountCents,
      taxaCents: feeCents,
      custoGatewayCents: 0,
      provider: pix.providerName,
      contraparte: cfg.recipientName,
    });
    if (duplicate) return;

    let payment;
    try {
      payment = await pix.cashOut({
        amountCents,
        externalId: transacaoId,
        pixKey: cfg.pixKey,
        pixKeyType,
        recipientName: cfg.recipientName,
        recipientDocument: cfg.recipientDocument ?? undefined,
        description: 'Saque automático',
      });
    } catch (err) {
      console.error('[auto-withdrawal] cashOut falhou', { userId, transacaoId, erro: String(err) });
      await reverseCashOut(db, transacaoId);
      return;
    }

    if (payment.status === 'paid') {
      await completeCashOut(db, transacaoId, payment.providerRef);
    } else if (payment.status === 'pending') {
      if (payment.providerRef) await setCashOutProviderRef(db, transacaoId, payment.providerRef);
    } else {
      await reverseCashOut(db, transacaoId);
      return;
    }

    await db.update(autoWithdrawalConfig).set({ lastRunAt: new Date() }).where(eq(autoWithdrawalConfig.userId, userId));
  } catch (err) {
    console.error('[auto-withdrawal] erro inesperado', { userId, erro: String(err) });
  }
}
