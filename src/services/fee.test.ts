import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { setGlobalFeeConfig, getGlobalFeeConfig, setUserFees, clearUserFees, resolveFeeConfig, setWalletFeeConfig, getTempPixKeyFeeSchedule, setTempPixKeyFeeSchedule } from './fee';
import { DEFAULT_FEE_CONFIG } from '@/domain/fee/fee-config';

describe('fee service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem linha global → fallback DEFAULT', async () => {
    expect(await getGlobalFeeConfig(testDb)).toEqual(DEFAULT_FEE_CONFIG);
  });

  const ZERO_SUPPLIER = { supplierCashIn: { percentBps: 0, fixedCents: 0 }, supplierCashOut: { percentBps: 0, fixedCents: 0 } };

  it('set/get global round-trip', async () => {
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 100, fixedCents: 0 }, cashOut: { percentBps: 300, fixedCents: 99 }, ...ZERO_SUPPLIER });
    expect(await getGlobalFeeConfig(testDb)).toEqual({ cashIn: { percentBps: 100, fixedCents: 0 }, cashOut: { percentBps: 300, fixedCents: 99 }, ...ZERO_SUPPLIER });
  });

  it('resolveFeeConfig sem override = global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 150, fixedCents: 10 }, cashOut: { percentBps: 150, fixedCents: 10 }, ...ZERO_SUPPLIER });
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 150, fixedCents: 10 }, cashOut: { percentBps: 150, fixedCents: 10 }, ...ZERO_SUPPLIER });
  });

  it('override só cash-out: cash-in herda global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 }, ...ZERO_SUPPLIER });
    await setUserFees(testDb, user.id, 'onlyup', { cashOutPercentBps: 0, cashOutFixedCents: 0 });
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 0, fixedCents: 0 }, ...ZERO_SUPPLIER });
  });

  it('clearUserFees volta pra global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 }, ...ZERO_SUPPLIER });
    await setUserFees(testDb, user.id, 'onlyup', { cashInPercentBps: 0 });
    await clearUserFees(testDb, user.id, 'onlyup');
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 }, ...ZERO_SUPPLIER });
  });

  it('taxa específica da carteira onlyup é respeitada (bug real: antes sempre caía na global)', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 }, ...ZERO_SUPPLIER });
    await setWalletFeeConfig(testDb, 'onlyup', { cashIn: { percentBps: 300, fixedCents: 99 }, cashOut: { percentBps: 300, fixedCents: 99 }, ...ZERO_SUPPLIER });
    expect(await resolveFeeConfig(testDb, user.id, 'onlyup')).toEqual({ cashIn: { percentBps: 300, fixedCents: 99 }, cashOut: { percentBps: 300, fixedCents: 99 }, ...ZERO_SUPPLIER });
  });

  it('sem taxa específica de carteira, onlyup também cai na global (mesmo comportamento do ggpix)', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 150, fixedCents: 20 }, cashOut: { percentBps: 150, fixedCents: 20 }, ...ZERO_SUPPLIER });
    expect(await resolveFeeConfig(testDb, user.id, 'onlyup')).toEqual({ cashIn: { percentBps: 150, fixedCents: 20 }, cashOut: { percentBps: 150, fixedCents: 20 }, ...ZERO_SUPPLIER });
  });

  it('override de usuário é isolado por carteira: onlyup não vaza pra ggpix', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 }, ...ZERO_SUPPLIER });
    await setUserFees(testDb, user.id, 'onlyup', { cashOutPercentBps: 0, cashOutFixedCents: 0 });
    expect(await resolveFeeConfig(testDb, user.id, 'onlyup')).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 0, fixedCents: 0 }, ...ZERO_SUPPLIER });
    expect(await resolveFeeConfig(testDb, user.id, 'ggpix')).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 }, ...ZERO_SUPPLIER });
  });
});

describe('supplier fee (margem)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('global guarda e resolve schedule do fornecedor', async () => {
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 },
      cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 },
      supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });
    const cfg = await getGlobalFeeConfig(testDb);
    expect(cfg.supplierCashIn.percentBps).toBe(350);
    expect(cfg.cashIn.percentBps).toBe(450);
  });

  it('rejeita supplier maior que cliente (margem negativa)', async () => {
    await expect(setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 300, fixedCents: 0 },
      cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 400, fixedCents: 0 },
      supplierCashOut: { percentBps: 350, fixedCents: 0 },
    })).rejects.toThrow();
  });

  it('override de usuário sobrepõe supplier; cai pro global quando null', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 }, cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 }, supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });
    await setUserFees(testDb, user.id, 'onlyup', { supplierCashInPercentBps: 300 });
    const cfg = await resolveFeeConfig(testDb, user.id);
    expect(cfg.supplierCashIn.percentBps).toBe(300);     // override
    expect(cfg.supplierCashOut.percentBps).toBe(350);    // global
    expect(cfg.cashIn.percentBps).toBe(450);             // global cliente
  });
});

describe('temp pix key fee schedule', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem configuração salva, cai no default do produto (2% + R$0,50)', async () => {
    expect(await getTempPixKeyFeeSchedule(testDb)).toEqual(DEFAULT_FEE_CONFIG.cashIn);
  });

  it('setTempPixKeyFeeSchedule grava e getTempPixKeyFeeSchedule reflete', async () => {
    await setTempPixKeyFeeSchedule(testDb, { percentBps: 300, fixedCents: 100 });
    expect(await getTempPixKeyFeeSchedule(testDb)).toEqual({ percentBps: 300, fixedCents: 100 });
  });

  it('setTempPixKeyFeeSchedule rejeita percentBps/fixedCents inválidos (reusa validarSchedule)', async () => {
    await expect(setTempPixKeyFeeSchedule(testDb, { percentBps: -1, fixedCents: 0 })).rejects.toMatchObject({ code: 'INVALID_FEE' });
    await expect(setTempPixKeyFeeSchedule(testDb, { percentBps: 0, fixedCents: -1 })).rejects.toMatchObject({ code: 'INVALID_FEE' });
  });

  it('não interfere no fee_config global nem no de outras carteiras (id isolado)', async () => {
    await setTempPixKeyFeeSchedule(testDb, { percentBps: 999, fixedCents: 999 });
    const { getGlobalFeeConfig, getWalletFeeConfig } = await import('./fee');
    expect((await getGlobalFeeConfig(testDb)).cashIn).toEqual(DEFAULT_FEE_CONFIG.cashIn);
    expect(await getWalletFeeConfig(testDb, 'asaas')).toBeNull();
  });
});
