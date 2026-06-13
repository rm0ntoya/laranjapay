import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { debitCashOut } from '@/src/services/ledger';
import { getOwnedTransacao } from '@/src/services/authorization';
import { ForbiddenError } from '@/src/lib/errors';

describe('getOwnedTransacao (anti-IDOR)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns the transaction when owned by the user', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'o-1', amountCents: 1000, taxaCents: 70, custoBspayCents: 0 });
    const t = await getOwnedTransacao(testDb, user.id, transacaoId);
    expect(t.id).toBe(transacaoId);
  });

  it('throws ForbiddenError when the transaction belongs to another user', async () => {
    const a = await createUser({ saldo: 100000 });
    const b = await createUser({ saldo: 0 });
    const { transacaoId } = await debitCashOut(testDb, { userId: a.user.id, idempotencyKey: 'o-2', amountCents: 1000, taxaCents: 70, custoBspayCents: 0 });
    await expect(getOwnedTransacao(testDb, b.user.id, transacaoId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('throws ForbiddenError (not found-leaking) for unknown id', async () => {
    const { user } = await createUser();
    await expect(getOwnedTransacao(testDb, user.id, '00000000-0000-0000-0000-000000000000'))
      .rejects.toBeInstanceOf(ForbiddenError);
  });
});
