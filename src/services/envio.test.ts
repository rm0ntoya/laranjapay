import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { setSecurityKey } from '@/src/services/security-key';
import { getSaldo } from '@/src/services/ledger';
import { transacoes } from '@/src/db/schema';
import { createMockBspay } from '@/src/lib/bspay/mock';
import type { BspayClient } from '@/src/lib/bspay/types';
import { criarEnvio } from './envio';
import {
  InsufficientFundsError, SecurityKeyError, NotVerifiedError, DomainError,
} from '@/src/lib/errors';

const RECIPIENT = { pixKey: 'maria@example.com', pixKeyType: 'email' as const, recipientName: 'Maria Teste' };

describe('criarEnvio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debits amount + fee and completes via bspay on accept', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    const result = await criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-1', ...RECIPIENT,
    });

    expect(result.feeCents).toBe(1050); // 2% + 50
    expect(result.totalDebitCents).toBe(51050);
    expect(result.status).toBe('completed');
    expect(result.bspayRef).toMatch(/^mock-pay-/);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transacaoId));
    expect(tx.estado).toBe('completed');
    expect(tx.direcao).toBe('cash_out');
  });

  it('leaves the transaction processing and debits the balance when bspay returns pending', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay({ pendingPayment: true });

    const result = await criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-pending-1', ...RECIPIENT,
    });

    expect(result.status).toBe('processing');
    expect(result.bspayRef).toMatch(/^mock-pay-/);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050); // saldo já debitado, aguarda webhook

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transacaoId));
    expect(tx.estado).toBe('processing');
    expect(tx.bspayRef).toMatch(/^mock-pay-/);
  });

  it('reverses the debit and throws PAYMENT_REJECTED when bspay rejects', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay({ rejectPayment: true });

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-2', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' });

    expect(await getSaldo(testDb, user.id)).toBe(100000); // estornado

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('failed');
  });

  it('throws InsufficientFundsError without calling bspay or creating a transaction', async () => {
    const { user } = await createUser({ saldo: 1000 });
    await setSecurityKey(testDb, user.id, '246810');
    let calls = 0;
    const bspay: BspayClient = {
      ...createMockBspay(),
      async makePayment(input) { calls += 1; return createMockBspay().makePayment(input); },
    };

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-3', ...RECIPIENT,
    })).rejects.toBeInstanceOf(InsufficientFundsError);

    expect(calls).toBe(0);
    expect(await getSaldo(testDb, user.id)).toBe(1000);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(0);
  });

  it('throws SecurityKeyError on wrong key without debiting', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '000001',
      idempotencyKey: 'env-4', ...RECIPIENT,
    })).rejects.toBeInstanceOf(SecurityKeyError);

    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('propagates KEY_NOT_SET when the user never configured a security key', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-5', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'KEY_NOT_SET' });
  });

  it('throws NotVerifiedError when KYC is not approved', async () => {
    const { user } = await createUser({ saldo: 100000, kycStatus: 'pending' });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-6', ...RECIPIENT,
    })).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('rejects invalid amount / recipient', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockBspay();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 0, securityKey: '246810', idempotencyKey: 'env-7a', ...RECIPIENT,
    })).rejects.toBeInstanceOf(DomainError);

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 1000, securityKey: '246810', idempotencyKey: 'env-7b',
      pixKey: '', pixKeyType: 'email', recipientName: 'X',
    })).rejects.toBeInstanceOf(DomainError);
  });

  it('is idempotent: a repeated idempotencyKey does not call bspay again or double-debit', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    let calls = 0;
    const real = createMockBspay();
    const bspay: BspayClient = { ...real, async makePayment(input) { calls += 1; return real.makePayment(input); } };

    const args = { userId: user.id, amountCents: 50000, securityKey: '246810', idempotencyKey: 'env-8', ...RECIPIENT };
    const first = await criarEnvio(testDb, bspay, args);
    const second = await criarEnvio(testDb, bspay, args);

    expect(second.transacaoId).toBe(first.transacaoId);
    expect(second.status).toBe('completed');
    expect(calls).toBe(1);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('reverses the debit and throws PAYMENT_PROVIDER_ERROR when bspay throws', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay: BspayClient = {
      ...createMockBspay(),
      async makePayment() { throw new Error('network timeout'); },
    };

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-9', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_ERROR' });

    expect(await getSaldo(testDb, user.id)).toBe(100000);

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('failed');
  });
});
