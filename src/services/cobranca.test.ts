import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cobrancas } from '@/db/schema';
import { getSaldo } from '@/services/ledger';
import { criarCobranca, getCobranca, processCobrancaWebhook } from './cobranca';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { NotFoundError } from '@/lib/errors';

const POSTBACK = 'https://app.example/api/webhooks/bspay/tok';

describe('criarCobranca', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('locks fee/net values via cashInFace and stores qrCode from bspay', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();

    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, descricao: 'Pedido #1', postbackUrl: POSTBACK });

    expect(cob.valorBaseCents).toBe(10000);
    expect(cob.taxaCents).toBe(250); // 2% + 50 centavos (DEFAULT_FEE_CONFIG.cashIn)
    expect(cob.liquidoCents).toBe(9750);
    expect(cob.status).toBe('pending');
    expect(cob.qrCode).toBe(`00020126...${cob.id}`);
    expect(cob.providerRef).toMatch(/^mock-in-/);
    expect(cob.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects non-positive amounts', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    await expect(criarCobranca(testDb, bspay, { userId: user.id, valorCents: 0, postbackUrl: POSTBACK }))
      .rejects.toThrow();
  });

  it('grava custoGatewayCents = taxa do fornecedor sobre o valor', async () => {
    const { setGlobalFeeConfig } = await import('./fee');
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 }, cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 }, supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });

    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));

    expect(row.custoGatewayCents).toBe(350); // 3,5% de 10000
    expect(row.taxaCents).toBe(450);       // 4,5% de 10000
    // margem = 450 - 350 = 100
  });
});

describe('getCobranca', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns null when the cobrança belongs to another user', async () => {
    const { user: owner } = await createUser({ saldo: 0 });
    const { user: other } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: owner.id, valorCents: 5000, postbackUrl: POSTBACK });

    expect(await getCobranca(testDb, { id: cob.id, userId: owner.id })).not.toBeNull();
    expect(await getCobranca(testDb, { id: cob.id, userId: other.id })).toBeNull();
  });
});

describe('processCobrancaWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits the user and marks the cobrança as paid', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const result = await processCobrancaWebhook(testDb, {
      providerEventId: 'bspay-evt-1', externalId: cob.id, status: 'PAID', contraparte: 'Pagador Teste',
    });
    expect(result.processed).toBe(true);

    expect(await getSaldo(testDb, user.id)).toBe(9750);

    const [updated] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(updated.status).toBe('paid');
    expect(updated.paidAt).not.toBeNull();
    expect(updated.transacaoId).not.toBeNull();
  });

  it('is idempotent for repeated provider events', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const ev = { providerEventId: 'bspay-evt-2', externalId: cob.id, status: 'PAID' as const };
    await processCobrancaWebhook(testDb, ev);
    const second = await processCobrancaWebhook(testDb, ev);

    expect(second.processed).toBe(false);
    expect(await getSaldo(testDb, user.id)).toBe(9750);
  });

  it('is a no-op (but acked) for non-PAID statuses', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const result = await processCobrancaWebhook(testDb, { providerEventId: 'bspay-evt-3', externalId: cob.id, status: 'WAITING' });
    expect(result.processed).toBe(true);
    expect(await getSaldo(testDb, user.id)).toBe(0);

    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('pending');
  });

  it('throws NotFoundError when externalId does not match any cobrança', async () => {
    await expect(processCobrancaWebhook(testDb, { providerEventId: 'bspay-evt-4', externalId: 'does-not-exist', status: 'PAID' }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});
