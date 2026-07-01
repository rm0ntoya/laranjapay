import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { debitCashOut } from '@/services/ledger';
import { getOwnedTransacao } from '@/services/authorization';
import { ForbiddenError } from '@/lib/errors';

describe('getOwnedTransacao (anti-IDOR)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns the transaction when owned by the user', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'o-1', amountCents: 1000, taxaCents: 70, custoGatewayCents: 0, provider: 'onlyup' });
    const t = await getOwnedTransacao(testDb, user.id, transacaoId);
    expect(t.id).toBe(transacaoId);
  });

  it('throws ForbiddenError when the transaction belongs to another user', async () => {
    const a = await createUser({ saldo: 100000 });
    const b = await createUser({ saldo: 0 });
    const { transacaoId } = await debitCashOut(testDb, { userId: a.user.id, idempotencyKey: 'o-2', amountCents: 1000, taxaCents: 70, custoGatewayCents: 0, provider: 'onlyup' });
    await expect(getOwnedTransacao(testDb, b.user.id, transacaoId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('throws ForbiddenError (not found-leaking) for unknown id', async () => {
    const { user } = await createUser();
    await expect(getOwnedTransacao(testDb, user.id, '00000000-0000-0000-0000-000000000000'))
      .rejects.toBeInstanceOf(ForbiddenError);
  });
});
