import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp } from '@/services/api-apps';
import { setWalletFeeConfig } from '@/services/fee';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { createMockOnlyUp } from '@/lib/payments/onlyup/mock';
import { createMockAsaas } from '@/lib/payments/asaas/mock';
import { setWalletSettings } from '@/services/platform-settings';
import type { PixProvider } from '@/lib/payments/types';
import { cobrancas, users } from '@/db/schema';
import { handleApiCashin } from './api-cashin';

const ENC_KEY = 'a'.repeat(64); // 32 bytes hex

describe('handleApiCashin', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('cashin com wallet ggpix grava provider=ggpix e usa a fee configurada pra ggpix', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.receive'],
    });

    // Fee distinta da default (200bps + 50 centavos) — só pra carteira ggpix.
    await setWalletFeeConfig(testDb, 'ggpix', {
      cashIn: { percentBps: 500, fixedCents: 100 },
      cashOut: { percentBps: 200, fixedCents: 50 },
      supplierCashIn: { percentBps: 0, fixedCents: 0 },
      supplierCashOut: { percentBps: 0, fixedCents: 0 },
    });

    const pix: PixProvider = createMockGgpix();

    const result = await handleApiCashin(testDb, pix, {
      userId: user.id,
      apiAppId: app.id,
      amountCents: 10000,
      wallet: 'ggpix',
    });

    // ggpix: 10000 * 500/10000 + 100 = 600 centavos = R$6,00
    expect(result.fee).toBe(6.0);
    // fee da ggpix não pode ser a mesma que a default do onlyup teria produzido
    // (onlyup default: 10000 * 200/10000 + 50 = 250 centavos = R$2,50)
    expect(result.fee).not.toBe(2.5);

    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.transactionId));
    expect(cob.provider).toBe('ggpix');
    expect(cob.taxaCents).toBe(600);
  });

  it('sem wallet informado, mantém compatibilidade: default onlyup, fee default', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Test App',
      scopes: ['pix.receive'],
    });

    // Fee distinta setada só pra ggpix — não deve afetar o cashin default (onlyup).
    await setWalletFeeConfig(testDb, 'ggpix', {
      cashIn: { percentBps: 500, fixedCents: 100 },
      cashOut: { percentBps: 200, fixedCents: 50 },
      supplierCashIn: { percentBps: 0, fixedCents: 0 },
      supplierCashOut: { percentBps: 0, fixedCents: 0 },
    });

    const pix: PixProvider = createMockOnlyUp();

    const result = await handleApiCashin(testDb, pix, {
      userId: user.id,
      apiAppId: app.id,
      amountCents: 10000,
    });

    // default (DEFAULT_FEE_CONFIG): 10000 * 200/10000 + 50 = 250 centavos = R$2,50
    expect(result.fee).toBe(2.5);

    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.transactionId));
    expect(cob.provider).toBe('onlyup');
    expect(cob.taxaCents).toBe(250);
  });

  it('onlyup/ggpix nunca passam asaasCustomerId pro cashIn (regressão)', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'Test App', scopes: ['pix.receive'] });
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'mock-in-1', copyPaste: 'qr', gatewayFeeCents: 99 });
    const pix: PixProvider = { ...createMockGgpix(), cashIn: cashInSpy };

    await handleApiCashin(testDb, pix, {
      userId: user.id, apiAppId: app.id, amountCents: 10000, wallet: 'ggpix',
    });

    expect(cashInSpy.mock.calls[0][0].asaasCustomerId).toBeUndefined();
  });
});

describe('handleApiCashin com carteira asaas (Task 9 — toggle enforcement + resolução de customer)', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('carteira desativada (default) → WALLET_DISABLED', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'Test App', scopes: ['pix.receive'] });
    const fakeAsaas = createMockAsaas();

    await expect(
      handleApiCashin(testDb, fakeAsaas, {
        userId: user.id, apiAppId: app.id, amountCents: 10000, wallet: 'asaas',
      }),
    ).rejects.toMatchObject({ code: 'WALLET_DISABLED' });
  });

  it('asaas habilitada + Cliente Fixo: resolve customer próprio e passa asaasCustomerId pro cashIn', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'Test App', scopes: ['pix.receive'] });
    await setWalletSettings(testDb, { asaasEnabled: true });
    await testDb.update(users).set({ asaasCustomerId: 'cus_own' }).where(eq(users.id, user.id));
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_1', copyPaste: 'qr', gatewayFeeCents: null });
    const fakeAsaas = { ...createMockAsaas(), cashIn: cashInSpy };

    const result = await handleApiCashin(testDb, fakeAsaas, {
      userId: user.id, apiAppId: app.id, amountCents: 10000, wallet: 'asaas',
    });

    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.transactionId));
    expect(cob.provider).toBe('asaas');
    expect(cashInSpy).toHaveBeenCalledWith(expect.objectContaining({ asaasCustomerId: 'cus_own' }));
  });

  it('asaas com asaasPayer: cria customer no grupo do usuário e usa o id', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'Test App', scopes: ['pix.receive'] });
    await setWalletSettings(testDb, { asaasEnabled: true });
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_2', copyPaste: 'qr', gatewayFeeCents: null });
    const fakeAsaas = { ...createMockAsaas(), cashIn: cashInSpy };

    await handleApiCashin(testDb, fakeAsaas, {
      userId: user.id, apiAppId: app.id, amountCents: 10000, wallet: 'asaas',
      asaasPayer: { name: 'Pagador X', cpfCnpj: '12345678909' },
    });

    expect(cashInSpy).toHaveBeenCalledWith(
      expect.objectContaining({ asaasCustomerId: expect.stringMatching(/^cus_/) }),
    );
  });
});
