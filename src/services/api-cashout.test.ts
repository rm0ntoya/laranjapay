import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { getSaldo } from '@/services/ledger';
import { transacoes } from '@/db/schema';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import type { PixProvider } from '@/lib/payments/types';
import { handleApiCashout } from './api-cashout';
import { setGlobalFeeConfig } from '@/services/fee';
import { setKycEnabled } from '@/services/platform-settings';
import { createApp } from '@/services/api-apps';
import { DomainError, NotVerifiedError } from '@/lib/errors';

const RECIPIENT = { pixKey: 'maria@example.com', keyType: 'email' as const, recipientName: 'Maria Teste', recipientDocument: '52998224725' };
const ENC_KEY = 'a'.repeat(64); // 32 bytes hex

describe('handleApiCashout', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('debits amount + fee and completes via provider on paid', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'paid' }; },
    };

    const result = await handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-1', ...RECIPIENT,
    });

    expect(result.fee).toBe(10.50); // 2% + R$0,50 in dollars (client fee)
    expect(result.status).toBe('confirmed');
    expect(result.transactionId).toMatch(/^[a-z0-9-]+$/);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transactionId));
    expect(tx.estado).toBe('completed');
    expect(tx.direcao).toBe('cash_out');
    expect(tx.apiAppId).toBe(app.id);
    expect(tx.externalId).toBe('ext-1');
  });

  it('leaves the transaction pending when provider returns pending', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'pending' }; },
    };

    const result = await handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-2', ...RECIPIENT,
    });

    expect(result.status).toBe('pending');
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transactionId));
    expect(tx.estado).toBe('processing');
  });

  it('reverses the debit and throws PAYMENT_REJECTED when provider fails', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
    const pix: PixProvider = {
      ...createMockGgpix(),
      async cashOut() { return { providerRef: 'mock-out-1', status: 'failed' }; },
    };

    await expect(handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-3', ...RECIPIENT,
    })).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' });

    expect(await getSaldo(testDb, user.id)).toBe(100000);

    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('failed');
  });

  it('throws NotVerifiedError when KYC is not approved', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000, kycStatus: 'pending' });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
    const pix = createMockGgpix();

    await expect(handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-4', ...RECIPIENT,
    })).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('rejects invalid amount / PIX key', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
    const pix = createMockGgpix();

    await expect(handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 0, apiAppId: app.id, externalId: 'ext-5', ...RECIPIENT,
    })).rejects.toBeInstanceOf(DomainError);

    await expect(handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 1000, apiAppId: app.id, externalId: 'ext-6',
      pixKey: '', keyType: 'email', recipientName: 'X',
    })).rejects.toBeInstanceOf(DomainError);
  });

  it('debita da carteira correta: saldo só em ggpix falha com wallet onlyup e funciona com wallet ggpix', async () => {
    const { user } = await createUser({ saldo: 100000, saldoOnlyup: 0, saldoGgpix: 100000 });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
    const onlyupPix: PixProvider = {
      ...createMockGgpix(),
      providerName: 'onlyup',
      async cashOut() { return { providerRef: 'mock-out-onlyup', status: 'paid' }; },
    };
    const ggpixPix: PixProvider = {
      ...createMockGgpix(),
      providerName: 'ggpix',
      async cashOut() { return { providerRef: 'mock-out-ggpix', status: 'paid' }; },
    };

    await expect(handleApiCashout(testDb, onlyupPix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-wallet-1', ...RECIPIENT,
    // mensagem usa o rótulo público da carteira (principal/secundária), nunca o nome do
    // provedor real (onlyup/ggpix) — ver PUBLIC_WALLET_LABEL em lib/errors.ts.
    })).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS', message: expect.stringContaining('principal') });

    const result = await handleApiCashout(testDb, ggpixPix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-wallet-2', ...RECIPIENT,
    });
    expect(result.status).toBe('confirmed');
  });

  it('records actual supplier cost (custoGatewayCents) from fee config', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000 });
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.send'],
    });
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

    const result = await handleApiCashout(testDb, pix, {
      userId: user.id, amountCents: 50000, apiAppId: app.id, externalId: 'ext-supplier-cost', ...RECIPIENT,
    });

    // client fee: 50000 * 450 / 10000 = 2250
    expect(result.fee).toBe(22.50);
    expect(result.status).toBe('confirmed');

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, result.transactionId));
    // Assert custoGatewayCents is recorded and equals fee(amountCents, supplierCashOut)
    expect(tx.custoGatewayCents).toBe(1750); // supplier fee: 50000 * 350 / 10000 = 1750
    expect(tx.custoGatewayCents).not.toBe(0);
  });
});
