import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { repairPendingCredits } from '@/services/temporary-pix-key-reconciliation';
import { temporaryPixKeyReceipts, contas } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('temporary-pix-key-reconciliation', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita um receipt VALID_IN_WINDOW com transacaoId nulo (crédito que falhou antes)', async () => {
    const { user } = await createUser();
    await testDb.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: 'tx1', endToEndId: 'E001', userId: user.id,
      addressKey: 'evp-1', grossAmountCents: 5000, providerFeeCents: 199, platformFeeCents: 150, netAmountCents: 4850,
      classification: 'VALID_IN_WINDOW', rawTransaction: {},
    });

    const r = await repairPendingCredits(testDb);
    expect(r).toEqual({ repaired: 1, stillFailing: 0 });

    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4850); // netAmountCents já gravado no receipt (grossAmountCents - platformFeeCents)
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.transacaoId).not.toBeNull();
  });

  it('não mexe em receipt ORPHAN_KEY (sem userId, não é reparável automaticamente)', async () => {
    await testDb.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: 'tx2', endToEndId: 'E002', addressKey: 'evp-x',
      grossAmountCents: 1000, netAmountCents: 1000, classification: 'ORPHAN_KEY', rawTransaction: {},
    });
    const r = await repairPendingCredits(testDb);
    expect(r).toEqual({ repaired: 0, stillFailing: 0 });
  });

  it('não mexe em receipt já creditado (transacaoId preenchido)', async () => {
    const { user } = await createUser();
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    await testDb.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: 'tx3', endToEndId: 'E003', userId: user.id, addressKey: 'evp-1',
      grossAmountCents: 1000, netAmountCents: 1000, classification: 'VALID_IN_WINDOW',
      rawTransaction: {}, transacaoId: null,
    });
    // simula já creditado noutra rodada, sem depender de transacaoId pra não creditar de novo
    await repairPendingCredits(testDb);
    const before = (await testDb.select().from(contas).where(eq(contas.userId, user.id)))[0].saldoAsaasCents;
    const r2 = await repairPendingCredits(testDb);
    expect(r2).toEqual({ repaired: 0, stillFailing: 0 });
    const after = (await testDb.select().from(contas).where(eq(contas.userId, user.id)))[0].saldoAsaasCents;
    expect(after).toBe(before);
  });
});
