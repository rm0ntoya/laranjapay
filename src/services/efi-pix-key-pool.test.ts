import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { replenishPool, pollActivatingKeys } from '@/services/efi-pix-key-pool';
import { efiPixKeys } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { EfiAddressKeysClient } from '@/lib/payments/efi/address-keys';

/** Mock local do client Efí (não existe módulo mock compartilhado como
 *  @/lib/payments/asaas/mock — o client Efí só expõe create/delete, ver address-keys.ts). */
function createMockEfiAddressKeys(): EfiAddressKeysClient {
  let counter = 0;
  return {
    async create() {
      counter += 1;
      return { key: `evp-mock-${counter}` };
    },
    async delete() {
      /* no-op — sucesso */
    },
  };
}

describe('efi-pix-key-pool — replenishPool', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria e disponibiliza uma chave direto (create() da Efí é síncrono, sem ACTIVATING)', async () => {
    const efi = createMockEfiAddressKeys();
    const r = await replenishPool(testDb, efi, { poolTarget: 5, poolMax: 20, createIntervalSeconds: 65 });
    expect(r.created).toBe(true);
    const rows = await testDb.select().from(efiPixKeys);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('AVAILABLE');
    expect(rows[0].providerKeyId).toMatch(/^evp-mock-/);
    expect(rows[0].activatedAt).not.toBeNull();
  });

  it('não cria se já atingiu poolTarget de AVAILABLE', async () => {
    const efi = createMockEfiAddressKeys();
    await replenishPool(testDb, efi, { poolTarget: 1, poolMax: 20, createIntervalSeconds: 0 });
    const r = await replenishPool(testDb, efi, { poolTarget: 1, poolMax: 20, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'POOL_TARGET_REACHED' });
    const rows = await testDb.select().from(efiPixKeys);
    expect(rows).toHaveLength(1);
  });

  it('não cria se atingiu poolMax de chaves não excluídas', async () => {
    const efi = createMockEfiAddressKeys();
    for (let i = 0; i < 2; i++) {
      await replenishPool(testDb, efi, { poolTarget: 10, poolMax: 2, createIntervalSeconds: 0 });
    }
    const r = await replenishPool(testDb, efi, { poolTarget: 10, poolMax: 2, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'POOL_MAX_REACHED' });
  });

  it('respeita o rate-limit de intervalo entre criações', async () => {
    const efi = createMockEfiAddressKeys();
    await replenishPool(testDb, efi, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 65 });
    const r = await replenishPool(testDb, efi, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 65 });
    expect(r).toEqual({ created: false, reason: 'RATE_LIMITED' });
  });

  it('marca ERROR e não lança se a Efí falhar na criação', async () => {
    const efi = createMockEfiAddressKeys();
    efi.create = async () => { throw new Error('efi: fora do ar'); };
    const r = await replenishPool(testDb, efi, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'PROVIDER_ERROR' });
    const [row] = await testDb.select().from(efiPixKeys);
    expect(row.status).toBe('ERROR');
    expect(row.createAttempts).toBe(1);
  });

  it('rate-limit/pool Efí é independente do sistema Asaas: não toca temporary_pix_keys', async () => {
    const { temporaryPixKeys } = await import('@/db/schema');
    const efi = createMockEfiAddressKeys();
    await replenishPool(testDb, efi, { poolTarget: 5, poolMax: 20, createIntervalSeconds: 65 });
    const asaasRows = await testDb.select().from(temporaryPixKeys);
    expect(asaasRows).toHaveLength(0);
  });
});

describe('efi-pix-key-pool — pollActivatingKeys', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('nunca encontra linhas ACTIVATING em condições normais (replenishPool nunca deixa uma lá — create() é síncrono)', async () => {
    const efi = createMockEfiAddressKeys();
    await replenishPool(testDb, efi, { poolTarget: 5, poolMax: 20, createIntervalSeconds: 0 });
    const r = await pollActivatingKeys(testDb, efi, { activationTimeoutSeconds: 180 });
    expect(r).toEqual({ activated: 0, timedOut: 0 });
  });

  it('marca ERROR uma linha ACTIVATING órfã e antiga (defensivo — sem chamar a Efí, client não expõe get())', async () => {
    const old = new Date(Date.now() - 999_000);
    const [row] = await testDb.insert(efiPixKeys).values({
      providerKeyId: 'addr_2', status: 'ACTIVATING', createdAt: old,
    }).returning();
    const efi = createMockEfiAddressKeys();

    const r = await pollActivatingKeys(testDb, efi, { activationTimeoutSeconds: 180 });
    expect(r).toEqual({ activated: 0, timedOut: 1 });
    const [updated] = await testDb.select().from(efiPixKeys).where(eq(efiPixKeys.id, row.id));
    expect(updated.status).toBe('ERROR');
  });
});
