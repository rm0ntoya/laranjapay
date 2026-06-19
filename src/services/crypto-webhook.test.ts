import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser, createCryptoWallet } from '@/test/factories';
import { processCryptoWebhook } from '@/services/crypto-webhook';
import { getCryptoSaldo, debitWithdraw } from '@/services/crypto-ledger';
import { cryptoTransactions } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('processCryptoWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('depósito confirmado credita saldo (líquido de taxa)', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', depositAddress: 'Taddr' });
    await processCryptoWebhook(testDb, {
      event: 'deposit.confirmed', providerEventId: 'evt-1', transaction_id: 'bsp-1',
      address: 'Taddr', asset: 'USDT', network: 'tron', amount: '100', confirmations: 25, tx_hash: '0xh',
    });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_000_000n);
  });

  it('é idempotente no providerEventId (não credita 2x)', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', depositAddress: 'Taddr' });
    const evt = { event: 'deposit.confirmed' as const, providerEventId: 'evt-dup', transaction_id: 'bsp-2', address: 'Taddr', asset: 'USDT', network: 'tron', amount: '100', confirmations: 25, tx_hash: '0xh' };
    await processCryptoWebhook(testDb, evt);
    await processCryptoWebhook(testDb, evt);
    expect(await getCryptoSaldo(testDb, w.id)).toBe(99_000_000n);
  });

  it('saque completed marca a tx como completed', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const { transacaoId } = await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'ext-wd',
      amountBaseUnits: 10_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest', externalId: 'ext-wd',
    });
    await processCryptoWebhook(testDb, { event: 'withdraw.completed', providerEventId: 'evt-3', transaction_id: 'bsp-wd', external_id: 'ext-wd', tx_hash: '0xsent', asset: 'USDT', network: 'tron', amount: '10', confirmations: 30 });
    const [tx] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.id, transacaoId));
    expect(tx.estado).toBe('completed');
    expect(tx.txHash).toBe('0xsent');
  });

  it('saque failed estorna saldo', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    await debitWithdraw(testDb, {
      walletId: w.id, userId: user.id, idempotencyKey: 'ext-wf',
      amountBaseUnits: 10_000_000n, feeBaseUnits: 0n, custoBspayBaseUnits: 0n,
      asset: 'USDT', network: 'tron', address: 'Tdest', externalId: 'ext-wf',
    });
    await processCryptoWebhook(testDb, { event: 'withdraw.failed', providerEventId: 'evt-4', transaction_id: 'bsp-wf', external_id: 'ext-wf', asset: 'USDT', network: 'tron', amount: '10', confirmations: 0 });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });
});
