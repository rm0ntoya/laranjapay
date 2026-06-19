import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { cryptoWallets, cryptoTransactions, type CryptoWallet } from '@/db/schema';
import { getAsset, toBaseUnits, validateAddress } from '@/lib/crypto/assets';
import { computeCryptoFee, resolveCryptoFeeConfig } from '@/services/fee';
import { debitWithdraw, reverseWithdraw, setWithdrawBspayRef, applyConversion } from '@/services/crypto-ledger';
import { DomainError } from '@/lib/errors';

export async function getOrCreateWallet(db: DB, userId: string, asset: string, network: string): Promise<CryptoWallet> {
  if (!getAsset(asset, network)) throw new DomainError(`ativo/rede não suportado: ${asset}/${network}`, 'UNSUPPORTED_ASSET');
  const [existing] = await db.select().from(cryptoWallets)
    .where(and(eq(cryptoWallets.userId, userId), eq(cryptoWallets.asset, asset), eq(cryptoWallets.network, network)));
  if (existing) return existing;
  const [created] = await db.insert(cryptoWallets).values({ userId, asset, network })
    .onConflictDoNothing({ target: [cryptoWallets.userId, cryptoWallets.asset, cryptoWallets.network] })
    .returning();
  if (created) return created;
  const [w] = await db.select().from(cryptoWallets)
    .where(and(eq(cryptoWallets.userId, userId), eq(cryptoWallets.asset, asset), eq(cryptoWallets.network, network)));
  return w;
}

export interface RequestDepositArgs { userId: string; asset: string; network: string; }
export async function requestDeposit(db: DB, bspay: BspayClient, args: RequestDepositArgs): Promise<{ walletId: string; depositAddress: string; asset: string; network: string; }> {
  const wallet = await getOrCreateWallet(db, args.userId, args.asset, args.network);
  if (wallet.depositAddress) {
    return { walletId: wallet.id, depositAddress: wallet.depositAddress, asset: args.asset, network: args.network };
  }
  // Carteira fixa via cashin documentado (sem amount) — retorna deposit_address de forma confiável.
  const { depositAddress } = await bspay.createCryptoDeposit({ asset: args.asset, network: args.network, externalId: nanoid() });
  await db.update(cryptoWallets).set({ depositAddress, updatedAt: new Date() }).where(eq(cryptoWallets.id, wallet.id));
  return { walletId: wallet.id, depositAddress, asset: args.asset, network: args.network };
}

export interface RequestWithdrawArgs {
  userId: string; asset: string; network: string; address: string; amountHuman: string; externalId?: string;
}
export async function requestWithdraw(db: DB, bspay: BspayClient, args: RequestWithdrawArgs): Promise<{ transacaoId: string }> {
  const asset = getAsset(args.asset, args.network);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  if (!validateAddress(args.address, asset)) throw new DomainError('endereço inválido para esta rede', 'INVALID_ADDRESS');

  const amount = toBaseUnits(args.amountHuman, asset);
  if (amount <= 0n) throw new DomainError('valor inválido', 'INVALID_AMOUNT');
  const feeCfg = await resolveCryptoFeeConfig(db, args.userId);
  const fee = computeCryptoFee(amount, feeCfg.withdraw);

  const wallet = await getOrCreateWallet(db, args.userId, args.asset, args.network);
  const externalId = args.externalId ?? nanoid();

  const { transacaoId } = await debitWithdraw(db, {
    walletId: wallet.id, userId: args.userId, idempotencyKey: externalId,
    amountBaseUnits: amount, feeBaseUnits: fee, custoBspayBaseUnits: 0n,
    asset: args.asset, network: args.network, address: args.address, externalId,
  });

  try {
    const res = await bspay.sendCrypto({ asset: args.asset, network: args.network, address: args.address, amount: args.amountHuman, externalId });
    if (res.status === 'rejected') {
      await reverseWithdraw(db, transacaoId);
      throw new DomainError('envio recusado pelo provedor', 'WITHDRAW_REJECTED');
    }
    await setWithdrawBspayRef(db, transacaoId, res.bspayRef);
    return { transacaoId };
  } catch (err) {
    await reverseWithdraw(db, transacaoId);
    if (err instanceof DomainError) throw err;
    throw new DomainError('falha ao enviar cripto', 'WITHDRAW_FAILED');
  }
}

export interface ConvertArgs {
  userId: string; fromAsset: string; fromNetwork: string; toCurrency: string; amountHuman: string; externalId?: string;
}

export async function convertQuote(db: DB, bspay: BspayClient, args: ConvertArgs) {
  const asset = getAsset(args.fromAsset, args.fromNetwork);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  return bspay.simulateConversion({ base: args.fromAsset, dest: args.toCurrency, amount: args.amountHuman });
}

export async function convertExecute(db: DB, bspay: BspayClient, args: ConvertArgs): Promise<{ conversionId: string }> {
  const asset = getAsset(args.fromAsset, args.fromNetwork);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  if (args.toCurrency !== 'BRL') throw new DomainError('v1 suporta apenas conversão para BRL', 'UNSUPPORTED_CONVERSION');

  const wallet = await getOrCreateWallet(db, args.userId, args.fromAsset, args.fromNetwork);
  const amountBase = toBaseUnits(args.amountHuman, asset);
  const externalId = args.externalId ?? nanoid();

  const exec = await bspay.executeConversion({ base: args.fromAsset, dest: 'BRL', amount: args.amountHuman, externalId });
  const brlCents = Math.round(Number(exec.amountTo) * 100);

  await applyConversion(db, {
    userId: args.userId, idempotencyKey: externalId,
    from: { kind: 'crypto', walletId: wallet.id, asset: args.fromAsset, network: args.fromNetwork, amountBaseUnits: amountBase },
    to: { kind: 'brl', amountCents: brlCents },
    feeBaseUnits: 0n, bspayRef: exec.conversionId,
  });
  return { conversionId: exec.conversionId };
}

export interface RequestCryptoChargeArgs {
  userId: string; asset: string; network: string; amountHuman: string; descricao?: string; externalId?: string;
}

export async function requestCryptoCharge(db: DB, bspay: BspayClient, args: RequestCryptoChargeArgs): Promise<{ address: string; amountHuman: string; bspayRef: string }> {
  const asset = getAsset(args.asset, args.network);
  if (!asset) throw new DomainError('ativo/rede não suportado', 'UNSUPPORTED_ASSET');
  const amount = toBaseUnits(args.amountHuman, asset);
  if (amount <= 0n) throw new DomainError('valor inválido', 'INVALID_AMOUNT');

  const wallet = await getOrCreateWallet(db, args.userId, args.asset, args.network);
  const externalId = args.externalId ?? nanoid();

  const dep = await bspay.createCryptoDeposit({ asset: args.asset, network: args.network, externalId, amount: args.amountHuman });

  await db.insert(cryptoTransactions).values({
    walletId: wallet.id, userId: args.userId, direcao: 'deposit', estado: 'pending',
    amountBaseUnits: amount, asset: args.asset, network: args.network,
    address: dep.depositAddress, bspayRef: dep.bspayRef, externalId, idempotencyKey: externalId,
  }).onConflictDoNothing({ target: cryptoTransactions.idempotencyKey });

  return { address: dep.depositAddress, amountHuman: args.amountHuman, bspayRef: dep.bspayRef };
}
