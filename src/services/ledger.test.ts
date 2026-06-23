import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { creditCashIn, getSaldo, debitCashOut, reverseCashOut, completeCashOut } from '@/services/ledger';
import { transacoes, ledgerEntries, transacoes as txTable } from '@/db/schema';
import { eq, eq as eqx } from 'drizzle-orm';
import { InsufficientFundsError, DailyLimitExceededError } from '@/lib/errors';

describe('creditCashIn', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits net amount to available balance and writes ledger rows', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'qr-1',
      valorBaseCents: 100000, taxaCents: 2050, custoGatewayCents: 1000,
      contraparte: 'João',
    });
    expect(await getSaldo(testDb, user.id)).toBe(97950);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('completed');
    const entries = await testDb.select().from(ledgerEntries).where(eq(ledgerEntries.transacaoId, txs[0].id));
    expect(entries.reduce((s, e) => s + e.valorCents, 0)).toBe(97950);
  });

  it('is idempotent on repeated idempotencyKey (no double credit)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const args = { userId: user.id, idempotencyKey: 'qr-dup', valorBaseCents: 100000, taxaCents: 2050, custoGatewayCents: 1000, contraparte: 'João' };
    await creditCashIn(testDb, args);
    await creditCashIn(testDb, args); // segunda vez: no-op
    expect(await getSaldo(testDb, user.id)).toBe(97950);
  });
});

describe('debitCashOut', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debits amount + fee atomically', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'send-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 500, contraparte: 'Maria' });
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('rejects overdraft (total > balance) and does not change balance', async () => {
    const { user } = await createUser({ saldo: 10000 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'send-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 }))
      .rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getSaldo(testDb, user.id)).toBe(10000);
  });

  it('prevents two concurrent debits from both succeeding on tight balance', async () => {
    const { user } = await createUser({ saldo: 51050 });
    const op = () => debitCashOut(testDb, { userId: user.id, idempotencyKey: `c-${Math.random()}`, amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 });
    const results = await Promise.allSettled([op(), op()]);
    const ok = results.filter(r => r.status === 'fulfilled').length;
    expect(ok).toBe(1);
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('enforces daily limit', async () => {
    const { user } = await createUser({ saldo: 1000000, dailyLimit: 60000 });
    await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'd-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'd-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 }))
      .rejects.toBeInstanceOf(DailyLimitExceededError);
  });

  it('is idempotent on repeated idempotencyKey: no double debit, returns same tx, duplicate flag', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const args = { userId: user.id, idempotencyKey: 'send-dup', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 };
    const first = await debitCashOut(testDb, args);
    const second = await debitCashOut(testDb, args);
    expect(second.transacaoId).toBe(first.transacaoId);
    expect(second.duplicate).toBe(true);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('does not leave an orphan debit when daily limit fails (full rollback)', async () => {
    const { user } = await createUser({ saldo: 1000000, dailyLimit: 40000 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'orphan-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 }))
      .rejects.toBeInstanceOf(DailyLimitExceededError);
    expect(await getSaldo(testDb, user.id)).toBe(1000000);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(0);
  });
});

describe('reverseCashOut / completeCashOut', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('reversal restores balance and marks tx failed', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'rev-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 });
    await reverseCashOut(testDb, transacaoId);
    expect(await getSaldo(testDb, user.id)).toBe(100000);
    const [t] = await testDb.select().from(txTable).where(eqx(txTable.id, transacaoId));
    expect(t.estado).toBe('failed');
  });

  it('complete marks tx completed without changing balance again', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'cmp-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 });
    await completeCashOut(testDb, transacaoId, 'bspay-xyz');
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
    const [t] = await testDb.select().from(txTable).where(eqx(txTable.id, transacaoId));
    expect(t.estado).toBe('completed');
    expect(t.providerRef).toBe('bspay-xyz');
  });

  it('reversal is idempotent (does not double-credit on second call)', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'rev-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0 });
    await reverseCashOut(testDb, transacaoId);
    await reverseCashOut(testDb, transacaoId);
    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });
});
