import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { setGlobalFeeConfig, getGlobalFeeConfig, setUserFees, clearUserFees, resolveFeeConfig } from './fee';
import { DEFAULT_FEE_CONFIG } from '@/domain/fee/fee-config';

describe('fee service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem linha global → fallback DEFAULT', async () => {
    expect(await getGlobalFeeConfig(testDb)).toEqual(DEFAULT_FEE_CONFIG);
  });

  it('set/get global round-trip', async () => {
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 100, fixedCents: 0 }, cashOut: { percentBps: 300, fixedCents: 99 } });
    expect(await getGlobalFeeConfig(testDb)).toEqual({ cashIn: { percentBps: 100, fixedCents: 0 }, cashOut: { percentBps: 300, fixedCents: 99 } });
  });

  it('resolveFeeConfig sem override = global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 150, fixedCents: 10 }, cashOut: { percentBps: 150, fixedCents: 10 } });
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 150, fixedCents: 10 }, cashOut: { percentBps: 150, fixedCents: 10 } });
  });

  it('override só cash-out: cash-in herda global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 } });
    await setUserFees(testDb, user.id, { cashOutPercentBps: 0, cashOutFixedCents: 0 });
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 0, fixedCents: 0 } });
  });

  it('clearUserFees volta pra global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 } });
    await setUserFees(testDb, user.id, { cashInPercentBps: 0 });
    await clearUserFees(testDb, user.id);
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 } });
  });
});

import { computeCryptoFee } from './fee';
import { DEFAULT_CRYPTO_FEE_CONFIG } from '@/domain/crypto/crypto-fee-config';

describe('computeCryptoFee', () => {
  it('aplica percentual em bps sobre unidades-base', () => {
    expect(computeCryptoFee(100_000_000n, DEFAULT_CRYPTO_FEE_CONFIG.deposit)).toBe(1_000_000n);
  });
  it('soma taxa fixa quando presente', () => {
    expect(computeCryptoFee(100_000_000n, { percentBps: 100, fixedBaseUnits: 50_000n })).toBe(1_050_000n);
  });
  it('arredonda para baixo (trunca) o componente percentual', () => {
    expect(computeCryptoFee(99n, { percentBps: 100, fixedBaseUnits: 0n })).toBe(0n);
  });
});
