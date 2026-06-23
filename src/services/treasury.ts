import { desc, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { treasuryWithdrawals, type TreasuryWithdrawal } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import type { TreasuryProvider } from '@/lib/payments/types';

export interface CriarTreasuryWithdrawArgs {
  amountBRLCents: number;
  walletId?: string;
  walletAddress?: string;
  createdByUserId: string;
}

/**
 * Cria um saque de tesouraria BRL -> USDT(BSC) via provedor cripto (GGPix).
 *
 * Ordem importa: gravamos a linha `pending` ANTES de chamar o provedor (idempotência via
 * externalId único). Se o provedor responder com sucesso, atualizamos providerRef +
 * estimatedUsdt + status. Se lançar, marcamos a linha `failed` com a razão e relançamos
 * um DomainError. Toda quantia BRL é em centavos inteiros.
 */
export async function criarTreasuryWithdraw(
  db: DB,
  provider: TreasuryProvider,
  args: CriarTreasuryWithdrawArgs,
): Promise<TreasuryWithdrawal> {
  const { amountBRLCents, walletId, walletAddress, createdByUserId } = args;

  if (!Number.isInteger(amountBRLCents) || amountBRLCents <= 0) {
    throw new DomainError('valor inválido', 'TREASURY_INVALID_AMOUNT');
  }

  const hasWalletId = typeof walletId === 'string' && walletId.length > 0;
  const hasWalletAddress = typeof walletAddress === 'string' && walletAddress.length > 0;
  if (hasWalletId === hasWalletAddress) {
    throw new DomainError('informe exatamente uma carteira (walletId ou walletAddress)', 'TREASURY_WALLET_REQUIRED');
  }

  const config = await provider.cryptoConfig();
  if (!config.enabled) {
    throw new DomainError('tesouraria cripto desabilitada', 'TREASURY_DISABLED');
  }
  if (amountBRLCents < config.minAmountBRLCents) {
    throw new DomainError('valor abaixo do mínimo permitido', 'TREASURY_BELOW_MIN');
  }
  if (amountBRLCents > config.maxAmountBRLCents) {
    throw new DomainError('valor acima do máximo permitido', 'TREASURY_ABOVE_MAX');
  }

  const externalId = `treasury:${crypto.randomUUID()}`;

  // Endereço gravado na linha: o conhecido na criação. Para walletId puro fica vazio até
  // o provedor resolver; usamos string vazia (coluna NOT NULL) por ora.
  const [row] = await db.insert(treasuryWithdrawals).values({
    externalId,
    amountBrlCents: amountBRLCents,
    walletAddress: hasWalletAddress ? walletAddress! : '',
    walletId: hasWalletId ? walletId! : null,
    status: 'pending',
    createdByUserId,
  }).returning();

  try {
    const result = await provider.cryptoWithdraw({
      amountBRLCents,
      externalId,
      walletId: hasWalletId ? walletId : undefined,
      walletAddress: hasWalletAddress ? walletAddress : undefined,
    });

    const [updated] = await db.update(treasuryWithdrawals)
      .set({
        providerRef: result.providerRef,
        estimatedUsdt: result.estimatedUSDT,
        status: result.status,
        updatedAt: new Date(),
      })
      .where(eq(treasuryWithdrawals.id, row.id))
      .returning();

    return updated;
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'falha desconhecida no provedor';
    await db.update(treasuryWithdrawals)
      .set({ status: 'failed', failureReason: reason, updatedAt: new Date() })
      .where(eq(treasuryWithdrawals.id, row.id));
    throw new DomainError(`falha ao processar saque de tesouraria: ${reason}`, 'TREASURY_PROVIDER_ERROR');
  }
}

/**
 * Atualiza o status de um saque consultando o provedor. Carrega a linha; se tiver
 * providerRef, consulta o status e grava status/actualUsdt/txHash/failureReason.
 */
export async function refreshTreasuryWithdrawStatus(
  db: DB,
  provider: TreasuryProvider,
  id: string,
): Promise<TreasuryWithdrawal> {
  const [row] = await db.select().from(treasuryWithdrawals).where(eq(treasuryWithdrawals.id, id));
  if (!row) throw new NotFoundError('saque de tesouraria não encontrado');
  if (!row.providerRef) return row;

  const status = await provider.cryptoWithdrawStatus(row.providerRef);

  const [updated] = await db.update(treasuryWithdrawals)
    .set({
      status: status.status,
      actualUsdt: status.actualUSDT,
      txHash: status.txHash,
      failureReason: status.failureReason ?? null,
      updatedAt: new Date(),
    })
    .where(eq(treasuryWithdrawals.id, id))
    .returning();

  return updated;
}

export async function listTreasuryWithdrawals(db: DB, limit: number): Promise<TreasuryWithdrawal[]> {
  return await db.select().from(treasuryWithdrawals)
    .orderBy(desc(treasuryWithdrawals.createdAt))
    .limit(limit);
}
