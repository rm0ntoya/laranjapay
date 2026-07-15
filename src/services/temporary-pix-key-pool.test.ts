import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { replenishPool, pollActivatingKeys } from '@/services/temporary-pix-key-pool';
import { temporaryPixKeys } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { createMockAsaasAddressKeys } from '@/lib/payments/asaas/mock';

describe('temporary-pix-key-pool — replenishPool', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria e ativa uma chave quando o pool está vazio (mock já retorna ACTIVE)', async () => {
    const asaas = createMockAsaasAddressKeys();
    const r = await replenishPool(testDb, asaas, { poolTarget: 5, poolMax: 20, createIntervalSeconds: 65 });
    expect(r.created).toBe(true);
    const rows = await testDb.select().from(temporaryPixKeys);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('AVAILABLE');
    expect(rows[0].pixKey).toMatch(/^evp-mock-/);
  });

  it('não cria se já atingiu poolTarget de AVAILABLE', async () => {
    const asaas = createMockAsaasAddressKeys();
    await replenishPool(testDb, asaas, { poolTarget: 1, poolMax: 20, createIntervalSeconds: 0 });
    const r = await replenishPool(testDb, asaas, { poolTarget: 1, poolMax: 20, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'POOL_TARGET_REACHED' });
    const rows = await testDb.select().from(temporaryPixKeys);
    expect(rows).toHaveLength(1);
  });

  it('não cria se atingiu poolMax de chaves não excluídas', async () => {
    const asaas = createMockAsaasAddressKeys();
    for (let i = 0; i < 2; i++) {
      await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 2, createIntervalSeconds: 0 });
    }
    const r = await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 2, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'POOL_MAX_REACHED' });
  });

  it('respeita o rate-limit de intervalo entre criações', async () => {
    const asaas = createMockAsaasAddressKeys();
    await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 65 });
    const r = await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 65 });
    expect(r).toEqual({ created: false, reason: 'RATE_LIMITED' });
  });

  it('marca ERROR e não lança se a Asaas falhar na criação', async () => {
    const asaas = createMockAsaasAddressKeys();
    asaas.create = async () => { throw new Error('asaas: fora do ar'); };
    const r = await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'PROVIDER_ERROR' });
    const [row] = await testDb.select().from(temporaryPixKeys);
    expect(row.status).toBe('ERROR');
    expect(row.createAttempts).toBe(1);
  });
});

describe('temporary-pix-key-pool — pollActivatingKeys', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('promove ACTIVATING -> AVAILABLE quando a Asaas confirma ACTIVE', async () => {
    const [row] = await testDb.insert(temporaryPixKeys).values({
      providerKeyId: 'addr_1', pixKey: null, status: 'ACTIVATING', createAttempts: 1,
    }).returning();
    const asaas = createMockAsaasAddressKeys();
    // força a chave existir no mock com status ACTIVE
    await asaas.create();
    asaas.get = async () => ({ id: 'addr_1', key: 'evp-real-1', type: 'EVP', status: 'ACTIVE', canBeDeleted: true, cannotBeDeletedReason: null });

    const r = await pollActivatingKeys(testDb, asaas);
    expect(r).toEqual({ activated: 1, timedOut: 0 });
    const [updated] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, row.id));
    expect(updated.status).toBe('AVAILABLE');
    expect(updated.pixKey).toBe('evp-real-1');
    expect(updated.activatedAt).not.toBeNull();
  });

  it('marca ERROR quando excede o timeout de ativação ainda em AWAITING_ACTIVATION', async () => {
    const old = new Date(Date.now() - 999_000);
    const [row] = await testDb.insert(temporaryPixKeys).values({
      providerKeyId: 'addr_2', status: 'ACTIVATING', createdAt: old,
    }).returning();
    const asaas = createMockAsaasAddressKeys();
    asaas.get = async () => ({ id: 'addr_2', key: 'evp2', type: 'EVP', status: 'AWAITING_ACTIVATION', canBeDeleted: false, cannotBeDeletedReason: null });

    const r = await pollActivatingKeys(testDb, asaas, { activationTimeoutSeconds: 180 });
    expect(r).toEqual({ activated: 0, timedOut: 1 });
    const [updated] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, row.id));
    expect(updated.status).toBe('ERROR');
  });
});
