import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const listWalletsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireUserId } = await import('@/lib/session');
  const userId = await requireUserId();
  const { getDb } = await import('@/lib/server/db.server');
  const { cryptoWallets } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const { fromBaseUnits, getAsset, listAssets } = await import('@/lib/crypto/assets');
  // assets = config puro (sempre disponível). wallets = best-effort: se a tabela ainda não
  // existe (migration pendente) ou a query falha, devolve lista vazia em vez de derrubar a tela.
  let wallets: Array<{ id: string; asset: string; network: string; label: string; saldo: string; pending: string; depositAddress: string | null }> = [];
  try {
    const rows = await getDb().select().from(cryptoWallets).where(eq(cryptoWallets.userId, userId));
    wallets = rows.map((w) => {
      const a = getAsset(w.asset, w.network);
      return {
        id: w.id,
        asset: w.asset,
        network: w.network,
        label: a?.label ?? `${w.asset} (${w.network})`,
        saldo: a ? fromBaseUnits(w.saldoBaseUnits, a) : String(w.saldoBaseUnits),
        pending: a ? fromBaseUnits(w.saldoPendingBaseUnits, a) : String(w.saldoPendingBaseUnits),
        depositAddress: w.depositAddress,
      };
    });
  } catch (err) {
    console.error('[crypto] listWallets: falha ao consultar carteiras (migration pendente?)', String(err));
  }
  return {
    wallets,
    assets: listAssets().map((a) => ({ symbol: a.symbol, network: a.network, label: a.label })),
  };
});

export const requestDepositFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ asset: z.string(), network: z.string() }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { requestDeposit } = await import('@/services/crypto-wallet');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), userId);
    return requestDeposit(getDb(), bspay, { userId, asset: data.asset, network: data.network });
  });

export const requestCryptoChargeFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      asset: z.string(),
      network: z.string(),
      amountHuman: z.string().min(1),
      descricao: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { requestCryptoCharge } = await import('@/services/crypto-wallet');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), userId);
    return requestCryptoCharge(getDb(), bspay, { userId, ...data });
  });

export const requestWithdrawFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      asset: z.string(),
      network: z.string(),
      address: z.string().min(1),
      amountHuman: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { requestWithdraw } = await import('@/services/crypto-wallet');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), userId);
    return requestWithdraw(getDb(), bspay, { userId, ...data });
  });

export const convertQuoteFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      fromAsset: z.string(),
      fromNetwork: z.string(),
      toCurrency: z.string(),
      amountHuman: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { convertQuote } = await import('@/services/crypto-wallet');
    return convertQuote(getDb(), bspay, { userId, ...data });
  });

export const convertExecuteFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      fromAsset: z.string(),
      fromNetwork: z.string(),
      toCurrency: z.string(),
      amountHuman: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { convertExecute } = await import('@/services/crypto-wallet');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), userId);
    return convertExecute(getDb(), bspay, { userId, ...data });
  });

export const getCryptoTxFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { cryptoTransactions } = await import('@/db/schema');
    const { and, eq } = await import('drizzle-orm');
    const { fromBaseUnits, getAsset } = await import('@/lib/crypto/assets');
    const [tx] = await getDb()
      .select()
      .from(cryptoTransactions)
      .where(and(eq(cryptoTransactions.id, data.id), eq(cryptoTransactions.userId, userId)));
    if (!tx) return { tx: null };
    const a = getAsset(tx.asset, tx.network);
    return {
      tx: {
        id: tx.id,
        direcao: tx.direcao,
        estado: tx.estado,
        asset: tx.asset,
        network: tx.network,
        amount: a ? fromBaseUnits(tx.amountBaseUnits, a) : String(tx.amountBaseUnits),
        fee: a ? fromBaseUnits(tx.feeBaseUnits, a) : String(tx.feeBaseUnits),
        address: tx.address,
        txHash: tx.txHash,
        confirmations: tx.confirmations,
        createdAt: tx.createdAt,
      },
    };
  });
