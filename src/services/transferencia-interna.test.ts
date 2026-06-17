import { describe, it, expect, beforeAll } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transferirInterno } from './transferencia-interna';
import { getSaldo } from './ledger';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

beforeAll(async () => {
  await ensureMigrated();
});

describe('transferirInterno', () => {
  it('debita remetente e credita destinatário sem taxa', async () => {
    await truncateAll();
    const { user: sender } = await createUser({ saldo: 10000 });
    const { user: receiver } = await createUser({ saldo: 0 });

    await testDb.update(users).set({ username: 'sender_u', kycStatus: 'approved', status: 'active' }).where(eq(users.id, sender.id));
    await testDb.update(users).set({ username: 'receiver_u', kycStatus: 'approved', status: 'active' }).where(eq(users.id, receiver.id));

    await transferirInterno(testDb, {
      fromUserId: sender.id,
      toUserId: receiver.id,
      toUsername: 'receiver_u',
      fromUsername: 'sender_u',
      amountCents: 5000,
      idempotencyKey: 'test-idem-1',
    });

    const saldoSender = await getSaldo(testDb, sender.id);
    const saldoReceiver = await getSaldo(testDb, receiver.id);

    expect(saldoSender).toBe(5000);
    expect(saldoReceiver).toBe(5000);
  });

  it('lança InsufficientFundsError se saldo insuficiente', async () => {
    await truncateAll();
    const { user: sender } = await createUser({ saldo: 100 });
    const { user: receiver } = await createUser({ saldo: 0 });
    await testDb.update(users).set({ username: 's2', kycStatus: 'approved', status: 'active' }).where(eq(users.id, sender.id));
    await testDb.update(users).set({ username: 'r2', kycStatus: 'approved', status: 'active' }).where(eq(users.id, receiver.id));

    await expect(transferirInterno(testDb, {
      fromUserId: sender.id,
      toUserId: receiver.id,
      toUsername: 'r2',
      fromUsername: 's2',
      amountCents: 200,
      idempotencyKey: 'test-idem-2',
    })).rejects.toThrow();
  });

  it('é idempotente com mesma idempotencyKey', async () => {
    await truncateAll();
    const { user: sender } = await createUser({ saldo: 10000 });
    const { user: receiver } = await createUser({ saldo: 0 });
    await testDb.update(users).set({ username: 's3', kycStatus: 'approved', status: 'active' }).where(eq(users.id, sender.id));
    await testDb.update(users).set({ username: 'r3', kycStatus: 'approved', status: 'active' }).where(eq(users.id, receiver.id));

    const args = {
      fromUserId: sender.id, toUserId: receiver.id,
      toUsername: 'r3', fromUsername: 's3',
      amountCents: 1000, idempotencyKey: 'test-idem-3',
    };
    await transferirInterno(testDb, args);
    await transferirInterno(testDb, args);

    const saldoSender = await getSaldo(testDb, sender.id);
    expect(saldoSender).toBe(9000);
  });
});
