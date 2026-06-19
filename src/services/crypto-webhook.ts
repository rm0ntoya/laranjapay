import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cryptoWallets, cryptoTransactions, webhookEventos } from '@/db/schema';
import { getAsset, toBaseUnits } from '@/lib/crypto/assets';
import { computeCryptoFee, resolveCryptoFeeConfig } from '@/services/fee';
import { creditDeposit, reverseWithdraw, completeWithdraw } from '@/services/crypto-ledger';

export interface CryptoWebhookPayload {
  event: 'deposit.confirmed' | 'deposit.pending' | 'withdraw.completed' | 'withdraw.failed' | 'conversion.confirmed';
  providerEventId: string;
  transaction_id: string;
  external_id?: string;
  address?: string;
  asset: string;
  network: string;
  amount: string;
  confirmations: number;
  tx_hash?: string;
}

/** Processa evento de cripto da BSPay. Idempotente via webhook_eventos.providerEventId. */
export async function processCryptoWebhook(db: DB, p: CryptoWebhookPayload): Promise<{ processed: boolean }> {
  const dedupe = await db.insert(webhookEventos).values({ providerEventId: p.providerEventId })
    .onConflictDoNothing({ target: webhookEventos.providerEventId }).returning();
  if (dedupe.length === 0) return { processed: false };

  const asset = getAsset(p.asset, p.network);
  if (!asset) return { processed: true };

  if (p.event === 'deposit.confirmed') {
    const [w] = await db.select().from(cryptoWallets)
      .where(and(eq(cryptoWallets.asset, p.asset), eq(cryptoWallets.network, p.network), eq(cryptoWallets.depositAddress, p.address ?? '')));
    if (!w) return { processed: true };
    const amount = toBaseUnits(p.amount, asset);
    const feeCfg = await resolveCryptoFeeConfig(db, w.userId);
    const fee = computeCryptoFee(amount, feeCfg.deposit);
    await creditDeposit(db, {
      walletId: w.id, userId: w.userId, idempotencyKey: `dep:${p.transaction_id}`,
      amountBaseUnits: amount, feeBaseUnits: fee, custoBspayBaseUnits: 0n,
      asset: p.asset, network: p.network, bspayRef: p.transaction_id, address: p.address, txHash: p.tx_hash,
    });
    return { processed: true };
  }

  if (p.event === 'withdraw.completed' || p.event === 'withdraw.failed') {
    const [tx] = await db.select().from(cryptoTransactions)
      .where(and(eq(cryptoTransactions.idempotencyKey, p.external_id ?? ''), eq(cryptoTransactions.direcao, 'withdraw')));
    if (!tx) return { processed: true };
    if (p.event === 'withdraw.completed') await completeWithdraw(db, tx.id, p.tx_hash ?? '', p.transaction_id);
    else await reverseWithdraw(db, tx.id);
    return { processed: true };
  }

  return { processed: true };
}
