import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { creditCashIn, getSaldo } from '@/src/services/ledger';
import { transacoes, ledgerEntries } from '@/src/db/schema';
import { eq } from 'drizzle-orm';

describe('creditCashIn', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits net amount to available balance and writes ledger rows', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'qr-1',
      valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000,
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
    const args = { userId: user.id, idempotencyKey: 'qr-dup', valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000, contraparte: 'João' };
    await creditCashIn(testDb, args);
    await creditCashIn(testDb, args); // segunda vez: no-op
    expect(await getSaldo(testDb, user.id)).toBe(97950);
  });
});
