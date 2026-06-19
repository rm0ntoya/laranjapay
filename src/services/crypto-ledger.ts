import { and, eq, gte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cryptoWallets, cryptoTransactions, cryptoLedgerEntries, contas } from '@/db/schema';
import { DomainError, InsufficientFundsError } from '@/lib/errors';

// AnyDb accepts both the top-level DB and a transaction handle
export type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Returns the available (confirmed) balance of a crypto wallet in base units. */
export async function getCryptoSaldo(db: AnyDb, walletId: string): Promise<bigint> {
  const [w] = await db
    .select({ s: cryptoWallets.saldoBaseUnits })
    .from(cryptoWallets)
    .where(eq(cryptoWallets.id, walletId));
  return w?.s ?? 0n;
}

// ─── Sub-task A: creditDeposit ────────────────────────────────────────────────

export interface CreditDepositArgs {
  walletId: string;
  userId: string;
  idempotencyKey: string;
  amountBaseUnits: bigint;
  feeBaseUnits: bigint;
  custoBspayBaseUnits: bigint;
  asset: string;
  network: string;
  bspayRef?: string;
  address?: string;
  txHash?: string;
}

/**
 * Credits a confirmed deposit: nets out fee, writes ledger entries and bumps
 * the wallet's available balance atomically. Idempotent on idempotencyKey.
 */
export async function creditDeposit(
  db: AnyDb,
  args: CreditDepositArgs,
): Promise<{ created: boolean }> {
  if (args.amountBaseUnits < 0n || args.feeBaseUnits < 0n || args.custoBspayBaseUnits < 0n) {
    throw new DomainError('valores de depósito não podem ser negativos', 'INVALID_AMOUNT');
  }
  const liquido = args.amountBaseUnits - args.feeBaseUnits;
  if (liquido < 0n) {
    throw new DomainError('taxa não pode exceder o valor bruto', 'INVALID_AMOUNT');
  }

  return (db as DB).transaction(async (tx) => {
    const inserted = await tx
      .insert(cryptoTransactions)
      .values({
        walletId: args.walletId,
        userId: args.userId,
        direcao: 'deposit',
        estado: 'completed',
        amountBaseUnits: args.amountBaseUnits,
        feeBaseUnits: args.feeBaseUnits,
        custoBspayBaseUnits: args.custoBspayBaseUnits,
        asset: args.asset,
        network: args.network,
        address: args.address,
        txHash: args.txHash,
        bspayRef: args.bspayRef,
        idempotencyKey: args.idempotencyKey,
      })
      .onConflictDoNothing({ target: cryptoTransactions.idempotencyKey })
      .returning();

    if (inserted.length === 0) return { created: false };
    const txRow = inserted[0];

    await tx.insert(cryptoLedgerEntries).values([
      {
        walletId: args.walletId,
        cryptoTransacaoId: txRow.id,
        categoria: 'bruto',
        valorBaseUnits: args.amountBaseUnits,
      },
      {
        walletId: args.walletId,
        cryptoTransacaoId: txRow.id,
        categoria: 'taxa',
        valorBaseUnits: -args.feeBaseUnits,
      },
    ]);

    await tx
      .update(cryptoWallets)
      .set({
        saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${liquido.toString()}::bigint`,
        updatedAt: new Date(),
      })
      .where(eq(cryptoWallets.id, args.walletId));

    return { created: true };
  });
}

// ─── Sub-task B: debitWithdraw / reverseWithdraw / completeWithdraw ───────────

export interface DebitWithdrawArgs {
  walletId: string;
  userId: string;
  idempotencyKey: string;
  amountBaseUnits: bigint;
  feeBaseUnits: bigint;
  custoBspayBaseUnits: bigint;
  asset: string;
  network: string;
  address: string;
  externalId?: string;
}

/**
 * Debits amount+fee from the wallet and creates a pending withdrawal transaction.
 * Idempotent: second call returns { duplicate: true } without further debiting.
 */
export async function debitWithdraw(
  db: DB,
  args: DebitWithdrawArgs,
): Promise<{ transacaoId: string; duplicate: boolean }> {
  if (args.amountBaseUnits <= 0n || args.feeBaseUnits < 0n) {
    throw new DomainError('valores de saque inválidos', 'INVALID_AMOUNT');
  }
  const total = args.amountBaseUnits + args.feeBaseUnits;

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(cryptoTransactions)
      .values({
        walletId: args.walletId,
        userId: args.userId,
        direcao: 'withdraw',
        estado: 'pending',
        amountBaseUnits: args.amountBaseUnits,
        feeBaseUnits: args.feeBaseUnits,
        custoBspayBaseUnits: args.custoBspayBaseUnits,
        asset: args.asset,
        network: args.network,
        address: args.address,
        externalId: args.externalId,
        idempotencyKey: args.idempotencyKey,
      })
      .onConflictDoNothing({ target: cryptoTransactions.idempotencyKey })
      .returning();

    if (inserted.length === 0) {
      const [existing] = await tx
        .select({ id: cryptoTransactions.id })
        .from(cryptoTransactions)
        .where(eq(cryptoTransactions.idempotencyKey, args.idempotencyKey));
      return { transacaoId: existing.id, duplicate: true };
    }
    const txRow = inserted[0];

    // Debit balance with overdraft guard in a single atomic UPDATE … WHERE saldo >= total
    const updated = await tx
      .update(cryptoWallets)
      .set({
        saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} - ${total.toString()}::bigint`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(cryptoWallets.id, args.walletId),
          gte(cryptoWallets.saldoBaseUnits, total),
        ),
      )
      .returning({ id: cryptoWallets.id });

    if (updated.length === 0) throw new InsufficientFundsError();

    await tx.insert(cryptoLedgerEntries).values([
      {
        walletId: args.walletId,
        cryptoTransacaoId: txRow.id,
        categoria: 'bruto',
        valorBaseUnits: -args.amountBaseUnits,
      },
      {
        walletId: args.walletId,
        cryptoTransacaoId: txRow.id,
        categoria: 'taxa',
        valorBaseUnits: -args.feeBaseUnits,
      },
    ]);

    return { transacaoId: txRow.id, duplicate: false };
  });
}

/**
 * Reverses a pending withdrawal: marks it failed and returns the funds to the wallet.
 */
export async function reverseWithdraw(
  db: AnyDb,
  transacaoId: string,
): Promise<{ reversed: boolean }> {
  return (db as DB).transaction(async (tx) => {
    const moved = await tx
      .update(cryptoTransactions)
      .set({ estado: 'failed' })
      .where(
        and(
          eq(cryptoTransactions.id, transacaoId),
          eq(cryptoTransactions.estado, 'pending'),
        ),
      )
      .returning();

    if (moved.length === 0) return { reversed: false };

    const t = moved[0];
    const total = t.amountBaseUnits + t.feeBaseUnits;

    await tx.insert(cryptoLedgerEntries).values({
      walletId: t.walletId,
      cryptoTransacaoId: t.id,
      categoria: 'estorno',
      valorBaseUnits: total,
    });

    await tx
      .update(cryptoWallets)
      .set({
        saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${total.toString()}::bigint`,
        updatedAt: new Date(),
      })
      .where(eq(cryptoWallets.id, t.walletId));

    return { reversed: true };
  });
}

/**
 * Marks a pending withdrawal as completed and records the on-chain tx hash.
 * Does NOT touch the balance (already debited at debit time).
 */
export async function completeWithdraw(
  db: AnyDb,
  transacaoId: string,
  txHash: string,
  bspayRef: string,
): Promise<{ completed: boolean }> {
  const moved = await (db as DB)
    .update(cryptoTransactions)
    .set({ estado: 'completed', txHash, bspayRef })
    .where(
      and(
        eq(cryptoTransactions.id, transacaoId),
        eq(cryptoTransactions.estado, 'pending'),
      ),
    )
    .returning();

  return { completed: moved.length > 0 };
}

/** Attaches a BSPay reference to a pending withdrawal without changing its state. */
export async function setWithdrawBspayRef(
  db: AnyDb,
  transacaoId: string,
  bspayRef: string,
): Promise<void> {
  await (db as DB)
    .update(cryptoTransactions)
    .set({ bspayRef })
    .where(
      and(
        eq(cryptoTransactions.id, transacaoId),
        eq(cryptoTransactions.estado, 'pending'),
      ),
    );
}

// ─── Sub-task C: applyConversion + pending deposit ────────────────────────────

type ConvLeg =
  | { kind: 'crypto'; walletId: string; asset: string; network: string; amountBaseUnits: bigint }
  | { kind: 'brl'; amountCents: number };

export interface ApplyConversionArgs {
  userId: string;
  idempotencyKey: string;
  from: ConvLeg;
  to: ConvLeg;
  feeBaseUnits: bigint;
  bspayRef?: string;
}

/**
 * Atomically moves value between a crypto wallet and a BRL conta (or vice-versa).
 * Idempotent on idempotencyKey.
 */
export async function applyConversion(
  db: DB,
  args: ApplyConversionArgs,
): Promise<{ applied: boolean }> {
  const cryptoLeg =
    args.from.kind === 'crypto'
      ? args.from
      : args.to.kind === 'crypto'
      ? args.to
      : null;

  if (!cryptoLeg) {
    throw new DomainError('conversão exige ao menos uma perna cripto', 'INVALID_CONVERSION');
  }

  return db.transaction(async (tx) => {
    const direcao = args.from.kind === 'crypto' ? 'convert_out' : 'convert_in';
    const cl = cryptoLeg as Extract<ConvLeg, { kind: 'crypto' }>;

    const inserted = await tx
      .insert(cryptoTransactions)
      .values({
        walletId: cl.walletId,
        userId: args.userId,
        direcao,
        estado: 'completed',
        amountBaseUnits: cl.amountBaseUnits,
        feeBaseUnits: args.feeBaseUnits,
        asset: cl.asset,
        network: cl.network,
        bspayRef: args.bspayRef,
        idempotencyKey: args.idempotencyKey,
      })
      .onConflictDoNothing({ target: cryptoTransactions.idempotencyKey })
      .returning();

    if (inserted.length === 0) return { applied: false };
    const txRow = inserted[0];

    // Debit the source leg
    if (args.from.kind === 'crypto') {
      const updated = await tx
        .update(cryptoWallets)
        .set({
          saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} - ${args.from.amountBaseUnits.toString()}::bigint`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(cryptoWallets.id, args.from.walletId),
            gte(cryptoWallets.saldoBaseUnits, args.from.amountBaseUnits),
          ),
        )
        .returning({ id: cryptoWallets.id });

      if (updated.length === 0) throw new InsufficientFundsError();

      await tx.insert(cryptoLedgerEntries).values({
        walletId: args.from.walletId,
        cryptoTransacaoId: txRow.id,
        categoria: 'conversao',
        valorBaseUnits: -args.from.amountBaseUnits,
      });
    } else {
      // from BRL
      const updated = await tx
        .update(contas)
        .set({
          saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${args.from.amountCents}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(contas.userId, args.userId),
            gte(contas.saldoDisponivelCents, args.from.amountCents),
          ),
        )
        .returning({ id: contas.id });

      if (updated.length === 0) throw new InsufficientFundsError();
    }

    // Credit the destination leg
    if (args.to.kind === 'crypto') {
      const credit = args.to.amountBaseUnits - args.feeBaseUnits;
      if (credit < 0n) throw new DomainError('taxa excede o valor convertido', 'INVALID_AMOUNT');

      await tx
        .update(cryptoWallets)
        .set({
          saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${credit.toString()}::bigint`,
          updatedAt: new Date(),
        })
        .where(eq(cryptoWallets.id, args.to.walletId));

      await tx.insert(cryptoLedgerEntries).values({
        walletId: args.to.walletId,
        cryptoTransacaoId: txRow.id,
        categoria: 'conversao',
        valorBaseUnits: credit,
      });
    } else {
      // to BRL
      await tx
        .update(contas)
        .set({
          saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${args.to.amountCents}`,
          updatedAt: new Date(),
        })
        .where(eq(contas.userId, args.userId));
    }

    return { applied: true };
  });
}

// ─── Pending deposit (on-chain confirmations) ─────────────────────────────────

export interface CreditPendingArgs {
  walletId: string;
  userId: string;
  idempotencyKey: string;
  amountBaseUnits: bigint;
  asset: string;
  network: string;
  bspayRef?: string;
  address?: string;
  txHash?: string;
  confirmations: number;
}

/**
 * Records an unconfirmed deposit: creates a `confirming` transaction and bumps
 * saldoPendingBaseUnits. Does NOT touch the available balance.
 */
export async function creditPendingDeposit(
  db: DB,
  args: CreditPendingArgs,
): Promise<{ created: boolean }> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(cryptoTransactions)
      .values({
        walletId: args.walletId,
        userId: args.userId,
        direcao: 'deposit',
        estado: 'confirming',
        amountBaseUnits: args.amountBaseUnits,
        asset: args.asset,
        network: args.network,
        address: args.address,
        txHash: args.txHash,
        bspayRef: args.bspayRef,
        confirmations: args.confirmations,
        idempotencyKey: args.idempotencyKey,
      })
      .onConflictDoNothing({ target: cryptoTransactions.idempotencyKey })
      .returning();

    if (inserted.length === 0) return { created: false };

    await tx
      .update(cryptoWallets)
      .set({
        saldoPendingBaseUnits: sql`${cryptoWallets.saldoPendingBaseUnits} + ${args.amountBaseUnits.toString()}::bigint`,
        updatedAt: new Date(),
      })
      .where(eq(cryptoWallets.id, args.walletId));

    return { created: true };
  });
}

/**
 * Confirms a pending deposit: moves funds from pending → available and writes ledger entries.
 * Idempotent via the `confirming` state guard.
 */
export async function confirmPendingDeposit(
  db: DB,
  { idempotencyKey, feeBaseUnits }: { idempotencyKey: string; feeBaseUnits: bigint },
): Promise<{ confirmed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx
      .update(cryptoTransactions)
      .set({ estado: 'completed', feeBaseUnits })
      .where(
        and(
          eq(cryptoTransactions.idempotencyKey, idempotencyKey),
          eq(cryptoTransactions.estado, 'confirming'),
        ),
      )
      .returning();

    if (moved.length === 0) return { confirmed: false };

    const t = moved[0];
    const liquido = t.amountBaseUnits - feeBaseUnits;
    if (liquido < 0n) throw new DomainError('taxa excede o depósito', 'INVALID_AMOUNT');

    await tx.insert(cryptoLedgerEntries).values([
      {
        walletId: t.walletId,
        cryptoTransacaoId: t.id,
        categoria: 'bruto',
        valorBaseUnits: t.amountBaseUnits,
      },
      {
        walletId: t.walletId,
        cryptoTransacaoId: t.id,
        categoria: 'taxa',
        valorBaseUnits: -feeBaseUnits,
      },
    ]);

    await tx
      .update(cryptoWallets)
      .set({
        saldoPendingBaseUnits: sql`${cryptoWallets.saldoPendingBaseUnits} - ${t.amountBaseUnits.toString()}::bigint`,
        saldoBaseUnits: sql`${cryptoWallets.saldoBaseUnits} + ${liquido.toString()}::bigint`,
        updatedAt: new Date(),
      })
      .where(eq(cryptoWallets.id, t.walletId));

    return { confirmed: true };
  });
}
