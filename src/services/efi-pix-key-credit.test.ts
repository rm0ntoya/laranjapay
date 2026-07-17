import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { processEfiPixKeyPayment } from '@/services/efi-pix-key-credit';
import { creditCashIn } from '@/services/ledger';
import { efiPixKeys, efiPixKeyReceipts, contas, transacoes } from '@/db/schema';
import type { EfiWebhookPixEntry } from '@/lib/payments/efi/webhook';
import { eq } from 'drizzle-orm';

function entry(over: Partial<EfiWebhookPixEntry> = {}): EfiWebhookPixEntry {
  return {
    endToEndId: 'E-EFI-0001',
    txid: 'txid-1',
    chave: 'evp-efi-1',
    amountCents: 5000, // R$50,00
    horario: new Date().toISOString(),
    infoPagador: 'Fulano de Tal',
    raw: { valor: '50.00', chave: 'evp-efi-1' },
    ...over,
  };
}

async function seedAssignedKey(userId: string, chave = 'evp-efi-1') {
  const [key] = await testDb.insert(efiPixKeys).values({
    providerKeyId: chave, status: 'ASSIGNED', assignedUserId: userId,
    activatedAt: new Date(), assignedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  }).returning();
  return key;
}

/** Invariante do CHECK saldo_wallets_sum_total: onlyup+ggpix+asaas+efi = disponivel. */
async function assertSumInvariant(userId: string) {
  const [c] = await testDb.select().from(contas).where(eq(contas.userId, userId));
  expect(c.saldoOnlyupCents + c.saldoGgpixCents + c.saldoAsaasCents + c.saldoEfiCents).toBe(c.saldoDisponivelCents);
}

describe('efi-pix-key-credit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita o dono da chave na carteira EFÍ (VALID_IN_WINDOW), fee default, sum-check preservado', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);

    const r = await processEfiPixKeyPayment(testDb, entry());
    expect(r).toMatchObject({ processed: true, creditedUserId: user.id });

    // Default do produto: fee(5000, {200,50}) = ceil(5000*0.02)+50 = 150. net = 4850.
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoEfiCents).toBe(4850);          // creditou a carteira efi ESPECÍFICA
    expect(conta.saldoOnlyupCents).toBe(0);          // e nenhuma outra
    expect(conta.saldoGgpixCents).toBe(0);
    expect(conta.saldoAsaasCents).toBe(0);
    expect(conta.saldoDisponivelCents).toBe(4850);
    await assertSumInvariant(user.id);

    const [receipt] = await testDb.select().from(efiPixKeyReceipts);
    expect(receipt.classification).toBe('VALID_IN_WINDOW');
    expect(receipt.grossAmountCents).toBe(5000);
    expect(receipt.platformFeeCents).toBe(150);
    expect(receipt.netAmountCents).toBe(4850);
    expect(receipt.transacaoId).not.toBeNull();

    // provider gravado como 'efi' na transação
    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, 'efipix:E-EFI-0001'));
    expect(tx.provider).toBe('efi');
    expect(tx.valorBaseCents).toBe(5000);
    expect(tx.taxaCents).toBe(150);
  });

  it('aplica o schedule Efí configurado no admin (gross - platformFee = net creditado)', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const { setEfiPixKeyFeeSchedule } = await import('@/services/fee');
    await setEfiPixKeyFeeSchedule(testDb, { percentBps: 300, fixedCents: 100 }); // 3% + R$1,00

    await processEfiPixKeyPayment(testDb, entry());

    // fee(5000,{300,100}) = 150+100 = 250. net = 4750.
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoEfiCents).toBe(4750);
    const [receipt] = await testDb.select().from(efiPixKeyReceipts);
    expect(receipt.platformFeeCents).toBe(250);
    expect(receipt.netAmountCents).toBe(4750);
    await assertSumInvariant(user.id);
  });

  it('IDEMPOTÊNCIA: a MESMA entrada de webhook entregue 2x credita só 1x', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);

    const first = await processEfiPixKeyPayment(testDb, entry());
    expect(first.processed).toBe(true);
    const second = await processEfiPixKeyPayment(testDb, entry());
    expect(second).toEqual({ processed: false });

    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoEfiCents).toBe(4850); // NÃO 9700
    const receipts = await testDb.select().from(efiPixKeyReceipts);
    expect(receipts).toHaveLength(1);
    const txs = await testDb.select().from(transacoes);
    expect(txs).toHaveLength(1);
    await assertSumInvariant(user.id);
  });

  it('chave desconhecida -> receipt ORPHAN_KEY, sem creditar ninguém', async () => {
    const r = await processEfiPixKeyPayment(testDb, entry({ chave: 'evp-inexistente' }));
    expect(r).toEqual({ processed: true });
    const [receipt] = await testDb.select().from(efiPixKeyReceipts);
    expect(receipt.classification).toBe('ORPHAN_KEY');
    expect(receipt.efiPixKeyId).toBeNull();
    expect(receipt.userId).toBeNull();
    const contasAfter = await testDb.select().from(contas);
    expect(contasAfter).toHaveLength(0);
  });

  it('chave existe mas ainda não atribuída (pool) -> ORPHAN_KEY sem crédito', async () => {
    const [key] = await testDb.insert(efiPixKeys).values({
      providerKeyId: 'evp-efi-1', status: 'AVAILABLE',
    }).returning();
    const r = await processEfiPixKeyPayment(testDb, entry());
    expect(r).toEqual({ processed: true });
    const [receipt] = await testDb.select().from(efiPixKeyReceipts);
    expect(receipt.classification).toBe('ORPHAN_KEY');
    expect(receipt.efiPixKeyId).toBe(key.id);
    expect(receipt.userId).toBeNull();
  });

  it('Pix tardio com chave já RETIRED ainda credita o dono original (LATE_AFTER_EXPIRATION)', async () => {
    const { user } = await createUser();
    const key = await seedAssignedKey(user.id);
    await testDb.update(efiPixKeys).set({
      status: 'RETIRED', expiresAt: new Date(Date.now() - 600_000), deletedAt: new Date(), retiredAt: new Date(),
    }).where(eq(efiPixKeys.id, key.id));

    const r = await processEfiPixKeyPayment(testDb, entry({ horario: new Date().toISOString() }));
    expect(r).toMatchObject({ processed: true, creditedUserId: user.id });
    const [receipt] = await testDb.select().from(efiPixKeyReceipts);
    expect(receipt.classification).toBe('LATE_AFTER_EXPIRATION');
  });

  it('ledger: creditCashIn(provider:"efi") move APENAS saldoEfiCents (fio WalletId->coluna)', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'manual-efi-1',
      valorBaseCents: 1000, taxaCents: 0, custoGatewayCents: 0, provider: 'efi',
    });
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoEfiCents).toBe(1000);
    expect(conta.saldoOnlyupCents).toBe(0);
    expect(conta.saldoGgpixCents).toBe(0);
    expect(conta.saldoAsaasCents).toBe(0);
    expect(conta.saldoDisponivelCents).toBe(1000);
    await assertSumInvariant(user.id);
  });

  it('MIGRAÇÃO 0088: linhas existentes com saldo_efi_cents=0 satisfazem o sum-check atualizado', async () => {
    // createUser insere uma conta SEM tocar saldo_efi (default 0) — se a migração/CHECK
    // estivesse errada, o INSERT falharia. Prova backward-compat do constraint atualizado.
    const { user } = await createUser({ saldo: 3000, saldoGgpix: 1000 }); // onlyup=2000, ggpix=1000, efi=0
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoEfiCents).toBe(0);
    expect(conta.saldoDisponivelCents).toBe(3000);
    await assertSumInvariant(user.id);
  });
});
