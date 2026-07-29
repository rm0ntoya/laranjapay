import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { creditCashIn, getSaldo, getSaldoPorCarteira, debitCashOut, debitManual, reverseCashOut, completeCashOut } from '@/services/ledger';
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
      valorBaseCents: 100000, taxaCents: 2050, custoGatewayCents: 1000, provider: 'onlyup',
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
    const args = { userId: user.id, idempotencyKey: 'qr-dup', valorBaseCents: 100000, taxaCents: 2050, custoGatewayCents: 1000, provider: 'onlyup' as const, contraparte: 'João' };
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
    await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'send-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 500, provider: 'onlyup', contraparte: 'Maria' });
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('rejects overdraft (total > balance) and does not change balance', async () => {
    const { user } = await createUser({ saldo: 10000 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'send-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' }))
      .rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getSaldo(testDb, user.id)).toBe(10000);
  });

  it('prevents two concurrent debits from both succeeding on tight balance', async () => {
    const { user } = await createUser({ saldo: 51050 });
    const op = () => debitCashOut(testDb, { userId: user.id, idempotencyKey: `c-${Math.random()}`, amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    const results = await Promise.allSettled([op(), op()]);
    const ok = results.filter(r => r.status === 'fulfilled').length;
    expect(ok).toBe(1);
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('enforces daily limit', async () => {
    const { user } = await createUser({ saldo: 1000000, dailyLimit: 60000 });
    await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'd-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'd-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' }))
      .rejects.toBeInstanceOf(DailyLimitExceededError);
  });

  it('is idempotent on repeated idempotencyKey: no double debit, returns same tx, duplicate flag', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const args = { userId: user.id, idempotencyKey: 'send-dup', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' as const };
    const first = await debitCashOut(testDb, args);
    const second = await debitCashOut(testDb, args);
    expect(second.transacaoId).toBe(first.transacaoId);
    expect(second.duplicate).toBe(true);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('does not leave an orphan debit when daily limit fails (full rollback)', async () => {
    const { user } = await createUser({ saldo: 1000000, dailyLimit: 40000 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'orphan-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' }))
      .rejects.toBeInstanceOf(DailyLimitExceededError);
    expect(await getSaldo(testDb, user.id)).toBe(1000000);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(0);
  });
});

describe('debitManual', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debits a specific wallet and records a cash_out transaction with the reason', async () => {
    const { user } = await createUser({ saldo: 50000, saldoOnlyup: 50000 });
    await debitManual(testDb, { userId: user.id, wallet: 'onlyup', cents: 20000, motivo: 'correção de crédito indevido' });

    expect(await getSaldo(testDb, user.id)).toBe(30000);
    expect((await getSaldoPorCarteira(testDb, user.id)).onlyup).toBe(30000);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(tx.direcao).toBe('cash_out');
    expect(tx.estado).toBe('completed');
    expect(tx.liquidoCents).toBe(-20000);
    expect(tx.contraparte).toContain('correção de crédito indevido');

    const entries = await testDb.select().from(ledgerEntries).where(eq(ledgerEntries.transacaoId, tx.id));
    expect(entries.reduce((s, e) => s + e.valorCents, 0)).toBe(-20000);
  });

  it('never leaves a wallet negative: rejects debit larger than that wallet balance, even if the user has more in another wallet', async () => {
    const { user } = await createUser({ saldo: 30000, saldoOnlyup: 10000, saldoGgpix: 20000 });
    await expect(debitManual(testDb, { userId: user.id, wallet: 'onlyup', cents: 15000, motivo: 'teste overdraft' }))
      .rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getSaldo(testDb, user.id)).toBe(30000);
    expect((await getSaldoPorCarteira(testDb, user.id)).onlyup).toBe(10000);
  });

  it('rejects zero/negative amounts and empty reason without touching the balance', async () => {
    const { user } = await createUser({ saldo: 10000, saldoOnlyup: 10000 });
    await expect(debitManual(testDb, { userId: user.id, wallet: 'onlyup', cents: 0, motivo: 'x' })).rejects.toThrow();
    await expect(debitManual(testDb, { userId: user.id, wallet: 'onlyup', cents: 1000, motivo: '  ' })).rejects.toThrow();
    expect(await getSaldo(testDb, user.id)).toBe(10000);
  });
});

describe('reverseCashOut / completeCashOut', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('reversal restores balance and marks tx failed', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'rev-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await reverseCashOut(testDb, transacaoId);
    expect(await getSaldo(testDb, user.id)).toBe(100000);
    const [t] = await testDb.select().from(txTable).where(eqx(txTable.id, transacaoId));
    expect(t.estado).toBe('failed');
  });

  it('complete marks tx completed without changing balance again', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'cmp-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await completeCashOut(testDb, transacaoId, 'bspay-xyz');
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
    const [t] = await testDb.select().from(txTable).where(eqx(txTable.id, transacaoId));
    expect(t.estado).toBe('completed');
    expect(t.providerRef).toBe('bspay-xyz');
  });

  it('reversal is idempotent (does not double-credit on second call)', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'rev-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await reverseCashOut(testDb, transacaoId);
    await reverseCashOut(testDb, transacaoId);
    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });
});

describe('isolamento de saldo por carteira (bug real: saque na onlyup sem saldo nela, usando saldo geral)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('rejeita saque via onlyup quando todo o saldo está na ggpix, mesmo com saldo TOTAL suficiente', async () => {
    const { user } = await createUser({ saldo: 100000, saldoOnlyup: 0, saldoGgpix: 100000 });
    expect(await getSaldo(testDb, user.id)).toBe(100000); // saldo total suficiente

    await expect(debitCashOut(testDb, {
      userId: user.id, idempotencyKey: 'wallet-iso-1', amountCents: 50000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'onlyup',
    })).rejects.toBeInstanceOf(InsufficientFundsError);

    // nada foi debitado
    expect(await getSaldo(testDb, user.id)).toBe(100000);
    expect(await getSaldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 0, ggpix: 100000, asaas: 0, efi: 0 });
  });

  it('permite saque via ggpix quando o saldo está na ggpix, e debita só a carteira certa', async () => {
    const { user } = await createUser({ saldo: 100000, saldoOnlyup: 0, saldoGgpix: 100000 });

    await debitCashOut(testDb, {
      userId: user.id, idempotencyKey: 'wallet-iso-2', amountCents: 50000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'ggpix',
    });

    expect(await getSaldo(testDb, user.id)).toBe(50000);
    expect(await getSaldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 0, ggpix: 50000, asaas: 0, efi: 0 });
  });

  it('creditCashIn credita só a carteira do provider — saldo por carteira reflete a origem real', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'wallet-iso-credit', valorBaseCents: 10000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'ggpix',
    });
    expect(await getSaldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 0, ggpix: 10000, asaas: 0, efi: 0 });
  });

  it('reverseCashOut devolve pra carteira certa (lida de transacoes.provider)', async () => {
    const { user } = await createUser({ saldo: 100000, saldoOnlyup: 0, saldoGgpix: 100000 });
    const { transacaoId } = await debitCashOut(testDb, {
      userId: user.id, idempotencyKey: 'wallet-iso-reverse', amountCents: 50000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'ggpix',
    });
    await reverseCashOut(testDb, transacaoId);
    expect(await getSaldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 0, ggpix: 100000, asaas: 0, efi: 0 });
  });
});

describe('ledger com carteira asaas', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creditCashIn credita saldoAsaasCents e saldoDisponivelCents, não mexe nas outras', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'asaas-k1', valorBaseCents: 10_000, taxaCents: 500,
      custoGatewayCents: 100, provider: 'asaas',
    });
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo).toEqual({ onlyup: 0, ggpix: 0, asaas: 9_500, efi: 0 });
    expect(await getSaldo(testDb, user.id)).toBe(9_500);
  });

  it('debitCashOut só saca do saldo asaas se a carteira for asaas (isolamento entre carteiras)', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'asaas-k1', valorBaseCents: 10_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'onlyup',
    });
    // saldo asaas é 0 — débito via asaas deve falhar mesmo com saldo total > 0
    await expect(
      debitCashOut(testDb, {
        userId: user.id, idempotencyKey: 'asaas-k2', amountCents: 1_000, taxaCents: 0,
        custoGatewayCents: 0, provider: 'asaas',
      }),
    ).rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getSaldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 10_000, ggpix: 0, asaas: 0, efi: 0 });
  });

  it('debitCashOut debita saldoAsaasCents quando há saldo suficiente na carteira asaas', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'asaas-k1', valorBaseCents: 10_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    await debitCashOut(testDb, {
      userId: user.id, idempotencyKey: 'asaas-k2', amountCents: 3_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(7_000);
    expect(saldo.onlyup).toBe(0);
    expect(saldo.ggpix).toBe(0);
  });

  it('reverseCashOut devolve ao saldoAsaasCents quando transacoes.provider é asaas', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'asaas-k1', valorBaseCents: 10_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    const { transacaoId } = await debitCashOut(testDb, {
      userId: user.id, idempotencyKey: 'asaas-k2', amountCents: 4_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    await reverseCashOut(testDb, transacaoId);
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(10_000);
  });
});
