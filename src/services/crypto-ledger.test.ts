import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser, createCryptoWallet } from '@/test/factories';
import {
  creditDeposit,
  getCryptoSaldo,
  debitWithdraw,
  reverseWithdraw,
  completeWithdraw,
  applyConversion,
  creditPendingDeposit,
  confirmPendingDeposit,
} from '@/services/crypto-ledger';
import { cryptoTransactions, cryptoLedgerEntries, contas } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { InsufficientFundsError } from '@/lib/errors';

// ─── SUB-TASK A ───────────────────────────────────────────────────────────────

describe('creditDeposit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita líquido (bruto - taxa) ao saldo disponível e grava ledger', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron' });
    await creditDeposit(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'dep-1',
      amountBaseUnits: 100_000_000n, feeBaseUnits: 500_000n, custoBspayBaseUnits: 100_000n,
      asset: 'USDT', network: 'tron', bspayRef: 'bsp-1', address: 'Taddr', txHash: '0xabc',
    });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_500_000n);
    const txs = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.walletId, w.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('completed');
    expect(txs[0].direcao).toBe('deposit');
    const entries = await testDb.select().from(cryptoLedgerEntries).where(eq(cryptoLedgerEntries.cryptoTransacaoId, txs[0].id));
    expect(entries.reduce((s, e) => s + e.valorBaseUnits, 0n)).toBe(99_500_000n);
  });

  it('é idempotente no mesmo idempotencyKey (não credita 2x)', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id);
    const args = {
      walletId: w.id, userId: user.id, idempotencyKey: 'dep-dup',
      amountBaseUnits: 100_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', bspayRef: 'bsp-2',
    };
    await creditDeposit(testDb, args);
    await creditDeposit(testDb, args);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });

  it('rejeita taxa maior que o valor bruto', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id);
    await expect(creditDeposit(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'dep-bad',
      amountBaseUnits: 100n, feeBaseUnits: 200n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron',
    })).rejects.toThrow();
  });
});

// ─── SUB-TASK B ───────────────────────────────────────────────────────────────

describe('debitWithdraw', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debita valor + taxa atomicamente e cria tx pending', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const { transacaoId, duplicate } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-1',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 1_000_000n, custoBspayBaseUnits: 500_000n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    });
    expect(duplicate).toBe(false);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(49_000_000n);
    const [txr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(txr.estado).toBe('pending');
    expect(txr.direcao).toBe('withdraw');
  });

  it('rejeita overdraft sem alterar saldo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 10_000_000n });
    await expect(debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-2',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    })).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(10_000_000n);
  });

  it('é idempotente: 2º submit retorna duplicate sem debitar de novo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const args = {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-dup',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    };
    await debitWithdraw(testDb, args);
    const second = await debitWithdraw(testDb, args);
    expect(second.duplicate).toBe(true);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(50_000_000n);
  });

  it('reverseWithdraw devolve saldo e marca failed', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const { transacaoId } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-rev',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 1_000_000n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    });
    const r = await reverseWithdraw(testDb, transacaoId);
    expect(r.reversed).toBe(true);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
    const [txr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(txr.estado).toBe('failed');
  });

  it('completeWithdraw marca completed e grava txHash sem mexer no saldo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const { transacaoId } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'wd-done',
      amountBaseUnits: 50_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest',
    });
    await completeWithdraw(testDb, transacaoId, '0xhash', 'bsp-wd');
    expect(await getCryptoSaldo(testDb, w.id)).toBe(50_000_000n);
    const [txr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(txr.estado).toBe('completed');
    expect(txr.txHash).toBe('0xhash');
  });
});

// ─── SUB-TASK C ───────────────────────────────────────────────────────────────

describe('applyConversion', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cripto->BRL: debita carteira cripto e credita saldo BRL em contas', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    await applyConversion(testDb, {
      userId: user.id, idempotencyKey: 'cv-1',
      from: { kind: 'crypto', walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      to: { kind: 'brl', amountCents: 52000 },
      feeBaseUnits: 0n,
    });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(0n);
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoDisponivelCents).toBe(52000);
  });

  it('BRL->cripto: debita contas e credita carteira cripto', async () => {
    const { user } = await createUser({ saldo: 52000 });
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 0n });
    await applyConversion(testDb, {
      userId: user.id, idempotencyKey: 'cv-2',
      from: { kind: 'brl', amountCents: 52000 },
      to: { kind: 'crypto', walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      feeBaseUnits: 0n,
    });
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoDisponivelCents).toBe(0);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });

  it('é idempotente no mesmo idempotencyKey', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { saldo: 100_000_000n });
    const args = {
      userId: user.id, idempotencyKey: 'cv-dup',
      from: { kind: 'crypto' as const, walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      to: { kind: 'brl' as const, amountCents: 52000 },
      feeBaseUnits: 0n,
    };
    await applyConversion(testDb, args);
    await applyConversion(testDb, args);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(0n);
  });

  it('rejeita conversão cripto->BRL sem saldo cripto suficiente', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { saldo: 10_000_000n });
    await expect(applyConversion(testDb, {
      userId: user.id, idempotencyKey: 'cv-bad',
      from: { kind: 'crypto', walletId: w.id, asset: 'USDT', network: 'tron', amountBaseUnits: 100_000_000n },
      to: { kind: 'brl', amountCents: 52000 }, feeBaseUnits: 0n,
    })).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(10_000_000n);
  });
});

describe('depósito pendente (confirmações on-chain)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creditPendingDeposit soma em saldoPending; confirmPendingDeposit move p/ disponível', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id);
    await creditPendingDeposit(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'pd-1',
      amountBaseUnits: 100_000_000n, asset: 'USDT', network: 'tron', bspayRef: 'bsp-pd', confirmations: 2,
    });
    const [wr] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.walletId, w.id));
    expect(wr.estado).toBe('confirming');
    expect(await getCryptoSaldo(testDb, w.id)).toBe(0n);

    await confirmPendingDeposit(testDb, { idempotencyKey: 'pd-1', feeBaseUnits: 500_000n });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_500_000n);
  });
});
