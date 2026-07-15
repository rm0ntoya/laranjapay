import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { processTemporaryPixKeyPayment } from '@/services/temporary-pix-key-credit';
import { temporaryPixKeys, temporaryPixKeyReceipts, contas, transacoes } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { AsaasAddressKeysClient, AsaasPixTransaction } from '@/lib/payments/asaas/address-keys';

function fakeAsaas(tx: Partial<AsaasPixTransaction>): AsaasAddressKeysClient {
  return {
    create: vi.fn(), get: vi.fn(), list: vi.fn(), delete: vi.fn(), lookupExternalKey: vi.fn(),
    getPixTransaction: vi.fn().mockResolvedValue({
      id: 'tx1', endToEndIdentifier: 'E00041', value: 50, effectiveDate: new Date().toISOString(),
      status: 'DONE', type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: 'evp-1', chargedFeeValue: 1.99,
      externalAccount: null,
      ...tx,
    }),
  };
}

async function seedAssignedKey(userId: string) {
  const [key] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: 'addr_1', pixKey: 'evp-1', status: 'ASSIGNED', assignedUserId: userId,
    activatedAt: new Date(), assignedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  }).returning();
  return key;
}

describe('temporary-pix-key-credit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita o usuário dono da chave (VALID_IN_WINDOW)', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({});

    const r = await processTemporaryPixKeyPayment(testDb, asaas, {
      providerEventId: 'evt1', paymentId: 'pay1', pixTransactionId: 'tx1',
    });
    expect(r).toMatchObject({ processed: true, creditedUserId: user.id });

    // Sem schedule configurado em fee_config('temp_pix_key'), cai no default do produto
    // (2% + R$0,50 — DEFAULT_FEE_CONFIG.cashIn): fee(5000, {200,50}) = ceil(5000*0.02)+50 = 150.
    // net = 5000 - 150 = 4850. O custo real da Asaas (199) NÃO é descontado do usuário —
    // fica só registrado em providerFeeCents pra bookkeeping de margem (150 - 199 = -49 aqui,
    // negativo com o default; é exatamente o caso que a Task 2b documenta como responsabilidade
    // do admin configurar acima do custo real).
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4850);

    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('VALID_IN_WINDOW');
    expect(receipt.grossAmountCents).toBe(5000);
    expect(receipt.providerFeeCents).toBe(199);
    expect(receipt.platformFeeCents).toBe(150);
    expect(receipt.netAmountCents).toBe(4850);
    expect(receipt.transacaoId).not.toBeNull();
  });

  it('usa o schedule configurado em fee_config quando o admin já configurou um (Task 2b)', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const { setTempPixKeyFeeSchedule } = await import('@/services/fee');
    await setTempPixKeyFeeSchedule(testDb, { percentBps: 300, fixedCents: 100 }); // 3% + R$1,00
    const asaas = fakeAsaas({});

    await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evtX', paymentId: 'payX', pixTransactionId: 'tx1' });

    // fee(5000, {300,100}) = ceil(5000*0.03)+100 = 150+100 = 250. net = 5000-250 = 4750.
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4750);
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.platformFeeCents).toBe(250);
  });

  it('é idempotente: reenviar o mesmo evento não credita 2x', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({});
    await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt1', paymentId: 'pay1', pixTransactionId: 'tx1' });
    const r2 = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt1', paymentId: 'pay1', pixTransactionId: 'tx1' });
    expect(r2).toEqual({ processed: false });
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4850);
  });

  it('ignora transação que não é CREDIT/ADDRESS_KEY/DONE', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({ originType: 'STATIC_QR_CODE' });
    const r = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt2', paymentId: 'pay2', pixTransactionId: 'tx1' });
    expect(r).toEqual({ processed: true });
    const receipts = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipts).toHaveLength(0);
  });

  it('chave desconhecida gera receipt ORPHAN_KEY sem lançar', async () => {
    const asaas = fakeAsaas({ addressKey: 'evp-nunca-existiu' });
    const r = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt3', paymentId: 'pay3', pixTransactionId: 'tx1' });
    expect(r).toEqual({ processed: true });
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('ORPHAN_KEY');
    expect(receipt.temporaryPixKeyId).toBeNull();
    expect(receipt.userId).toBeNull();
  });

  it('chave existe mas ainda sem usuário atribuído (AVAILABLE no pool) gera receipt ORPHAN_KEY sem creditar ninguém', async () => {
    // Cenário real: um pagador digita a EVP crua manualmente e manda um Pix pra ela enquanto
    // ainda está AVAILABLE no pool (nunca foi entregue a um usuário). Código antigo fazia só
    // `if (!userId) return { processed: true }` — nenhum receipt, nenhum log: o dinheiro caía
    // na conta Asaas da plataforma sem NENHUM rastro local. Este teste teria FALHADO antes do
    // fix (nenhuma linha em temporaryPixKeyReceipts pra buscar → `receipt` seria undefined e
    // `receipt.classification` estouraria).
    const [key] = await testDb.insert(temporaryPixKeys).values({
      providerKeyId: 'addr_pool_1', pixKey: 'evp-1', status: 'AVAILABLE',
    }).returning();

    const asaas = fakeAsaas({});
    const r = await processTemporaryPixKeyPayment(testDb, asaas, {
      providerEventId: 'evt5', paymentId: 'pay5', pixTransactionId: 'tx1',
    });
    expect(r).toEqual({ processed: true });

    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('ORPHAN_KEY');
    expect(receipt.temporaryPixKeyId).toBe(key.id);
    expect(receipt.userId).toBeNull();

    // Nenhum saldo mexido em lugar nenhum — nem conta criada pra ninguém.
    const contasAfter = await testDb.select().from(contas);
    expect(contasAfter).toHaveLength(0);
  });

  it('credita ao usuário original mesmo com a chave já RETIRED (Pix tardio, spec §9.3)', async () => {
    const { user } = await createUser();
    const key = await seedAssignedKey(user.id);
    await testDb.update(temporaryPixKeys).set({
      status: 'RETIRED', expiresAt: new Date(Date.now() - 600_000), deletedAt: new Date(), retiredAt: new Date(),
    }).where(eq(temporaryPixKeys.id, key.id));

    const asaas = fakeAsaas({});
    const r = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt4', paymentId: 'pay4', pixTransactionId: 'tx1' });
    expect(r).toMatchObject({ processed: true, creditedUserId: user.id });
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('LATE_AFTER_EXPIRATION');
  });

  it('grava contraparte "Nome · Banco" na transação e retorna payerName/netAmountCents', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({
      externalAccount: { name: 'ELIANE CRISTINA PINTO', cpfCnpj: '***.686.126-**', ispbName: 'BANCO SANTANDER (BRASIL) S.A.' },
    });

    const r = await processTemporaryPixKeyPayment(testDb, asaas, {
      providerEventId: 'evt5', paymentId: 'pay5', pixTransactionId: 'tx1',
    });
    expect(r.payerName).toBe('ELIANE CRISTINA PINTO');
    expect(r.netAmountCents).toBe(4850);

    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, 'tmppix:E00041'));
    expect(tx.contraparte).toBe('ELIANE CRISTINA PINTO · BANCO SANTANDER (BRASIL) S.A.');
  });

  it('sem externalAccount a contraparte fica nula e payerName undefined', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const r = await processTemporaryPixKeyPayment(testDb, fakeAsaas({}), {
      providerEventId: 'evt6', paymentId: 'pay6', pixTransactionId: 'tx1',
    });
    expect(r.payerName).toBeUndefined();
    expect(r.netAmountCents).toBe(4850);
    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, 'tmppix:E00041'));
    expect(tx.contraparte).toBeNull();
  });
});
