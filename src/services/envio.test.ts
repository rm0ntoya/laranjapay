import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { setSecurityKey } from '@/services/security-key';
import { getSaldo } from '@/services/ledger';
import { transacoes } from '@/db/schema';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { createMockOnlyUp } from '@/lib/payments/onlyup/mock';
import type { PixProvider } from '@/lib/payments/types';
import { criarEnvio } from './envio';
import { setGlobalFeeConfig } from '@/services/fee';
import { setKycEnabled } from '@/services/platform-settings';
import {
  InsufficientFundsError, SecurityKeyError, NotVerifiedError, DomainError,
} from '@/lib/errors';

const RECIPIENT = { pixKey: 'maria@example.com', pixKeyType: 'email' as const, recipientName: 'Maria Teste', recipientDocument: '52998224725' };

describe('criarEnvio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debits amount + fee and completes via provider on paid', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'paid' }; },
    };

    const result = await criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-1', ...RECIPIENT,
    });

    expect(result.feeCents).toBe(1050); // 2% + 50
    expect(result.totalDebitCents).toBe(51050);
    expect(result.status).toBe('completed');
    expect(result.providerRef).toMatch(/^mock-out-/);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transacaoId));
    expect(tx.estado).toBe('completed');
    expect(tx.direcao).toBe('cash_out');
  });

  it('leaves the transaction processing and debits the balance when provider returns pending', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'pending' }; },
    };

    const result = await criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-pending-1', ...RECIPIENT,
    });

    expect(result.status).toBe('processing');
    expect(result.providerRef).toMatch(/^mock-out-/);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050); // saldo já debitado, aguarda webhook

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transacaoId));
    expect(tx.estado).toBe('processing');
    expect(tx.providerRef).toMatch(/^mock-out-/);
  });

  it('reverses the debit and throws PAYMENT_REJECTED when provider fails', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'failed' }; },
    };

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-2', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' });

    expect(await getSaldo(testDb, user.id)).toBe(100000); // estornado

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('failed');
  });

  it('throws InsufficientFundsError without calling the provider or creating a transaction', async () => {
    const { user } = await createUser({ saldo: 1000, saldoGgpix: 1000 });
    await setSecurityKey(testDb, user.id, '246810');
    let calls = 0;
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { calls += 1; return { providerRef: 'mock-out-1', status: 'paid' }; },
    };

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-3', ...RECIPIENT,
    })).rejects.toBeInstanceOf(InsufficientFundsError);

    expect(calls).toBe(0);
    expect(await getSaldo(testDb, user.id)).toBe(1000);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(0);
  });

  it('throws SecurityKeyError on wrong key without debiting', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pix = createMockGgpix();

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '000001',
      idempotencyKey: 'env-4', ...RECIPIENT,
    })).rejects.toBeInstanceOf(SecurityKeyError);

    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('propagates KEY_NOT_SET when the user never configured a security key', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    const pix = createMockGgpix();

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-5', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'KEY_NOT_SET' });
  });

  it('throws NotVerifiedError when KYC is not approved', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000, kycStatus: 'pending' });
    await setSecurityKey(testDb, user.id, '246810');
    const pix = createMockGgpix();

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-6', ...RECIPIENT,
    })).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('rejects invalid amount / recipient', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pix = createMockGgpix();

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 0, securityKey: '246810', idempotencyKey: 'env-7a', ...RECIPIENT,
    })).rejects.toBeInstanceOf(DomainError);

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 1000, securityKey: '246810', idempotencyKey: 'env-7b',
      pixKey: '', pixKeyType: 'email', recipientName: 'X',
    })).rejects.toBeInstanceOf(DomainError);
  });

  it('is idempotent: a repeated idempotencyKey does not call the provider again or double-debit', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    let calls = 0;
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { calls += 1; return { providerRef: 'mock-out-1', status: 'paid' }; },
    };

    const args = { userId: user.id, amountCents: 50000, securityKey: '246810', idempotencyKey: 'env-8', ...RECIPIENT };
    const first = await criarEnvio(testDb, pix, args);
    const second = await criarEnvio(testDb, pix, args);

    expect(second.transacaoId).toBe(first.transacaoId);
    expect(second.status).toBe('completed');
    expect(calls).toBe(1);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('reverses the debit and throws PAYMENT_PROVIDER_ERROR when the provider throws', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { throw new Error('network timeout'); },
    };

    await expect(criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-9', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_ERROR' });

    expect(await getSaldo(testDb, user.id)).toBe(100000);

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('failed');
  });

  it('records actual supplier cost (custoGatewayCents) from fee config', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    // Set distinct fees: client 450 bps, supplier 350 bps
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 },
      cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 },
      supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'paid' }; },
    };

    const result = await criarEnvio(testDb, pix, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-supplier-cost', ...RECIPIENT,
    });

    // client fee: 50000 * 450 / 10000 = 2250
    expect(result.feeCents).toBe(2250);
    // supplier cost: 50000 * 350 / 10000 = 1750
    expect(result.status).toBe('completed');

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transacaoId));
    // Assert custoGatewayCents is recorded and equals fee(amountCents, supplierCashOut)
    expect(tx.custoGatewayCents).toBe(1750);
    expect(tx.custoGatewayCents).not.toBe(0);
  });

  it('aceita cash-out via qualquer provider (onlyup e ggpix) agora que ambos funcionam', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    const pixOnlyUp: PixProvider = {
      ...createMockOnlyUp(),
      providerName: 'onlyup',
      async cashOut() { return { providerRef: 'mock-out-1', status: 'paid' }; },
    };

    const result = await criarEnvio(testDb, pixOnlyUp, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-onlyup-1', ...RECIPIENT,
    });

    expect(result.status).toBe('completed');
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('deriva recipientDocument da própria chave quando o tipo é cpf/cnpj e nenhum documento foi informado', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    let capturedDocument: string | undefined;
    const pixOnlyUp: PixProvider = {
      ...createMockOnlyUp(),
      providerName: 'onlyup',
      async cashOut(input) {
        capturedDocument = input.recipientDocument;
        return { providerRef: 'mock-out-2', status: 'paid' };
      },
    };

    await criarEnvio(testDb, pixOnlyUp, {
      userId: user.id, amountCents: 50000, securityKey: '246810',
      idempotencyKey: 'env-onlyup-2',
      pixKey: '111.222.333-96',
      pixKeyType: 'cpf',
      recipientName: 'Fulano',
      // recipientDocument ausente de propósito — chave já é o CPF.
    });

    expect(capturedDocument).toBe('11122233396');
  });
});
