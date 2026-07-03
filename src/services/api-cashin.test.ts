import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp } from '@/services/api-apps';
import { setWalletFeeConfig } from '@/services/fee';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { createMockOnlyUp } from '@/lib/payments/onlyup/mock';
import type { PixProvider } from '@/lib/payments/types';
import { cobrancas } from '@/db/schema';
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
});
