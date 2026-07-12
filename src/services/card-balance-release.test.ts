import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cardCobrancas, contas } from '@/db/schema';
import { liberarSaldoCartaoVencido, getSaldoPendenteCartao } from './card-balance-release';

async function criarCobrancaRecebida(userId: string, opts: { availableAt: Date; liquido?: number }) {
  const [cob] = await testDb.insert(cardCobrancas).values({
    userId, valorCents: 10000, taxaCents: 300, liquidoCents: opts.liquido ?? 9700, custoGatewayCents: 348,
    installmentCount: 1, status: 'received', payerName: 'C', payerCpfCnpj: '11144477735', payerEmail: 'c@t.com',
    asaasPaymentId: `pay_${Math.random().toString(36).slice(2)}`, receivedAt: new Date(), availableAt: opts.availableAt,
  }).returning();
  return cob;
}

describe('card-balance-release', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('libera cobrança com available_at <= now e credita o saldo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() - 1000) });

    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(1);

    const [updated] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cob.id));
    expect(updated.releasedAt).not.toBeNull();
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(9700);
    expect(conta.saldoAsaasCents).toBe(9700);
  });

  it('NÃO libera cobrança cujo available_at ainda é futuro', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() + 60_000) });
    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(0);
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(0);
  });

  it('é idempotente: rodar 2x não credita 2x', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() - 1000) });
    await liberarSaldoCartaoVencido(testDb);
    const r2 = await liberarSaldoCartaoVencido(testDb);
    expect(r2.liberadas).toBe(0);
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(9700);
  });

  it('não libera cobrança que virou chargeback (status != received)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() - 1000) });
    await testDb.update(cardCobrancas).set({ status: 'chargeback' }).where(eq(cardCobrancas.id, cob.id));
    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(0);
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(0);
  });

  it('getSaldoPendenteCartao soma received-não-liberados', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() + 60_000), liquido: 5000 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() + 60_000), liquido: 3000 });
    expect(await getSaldoPendenteCartao(testDb, user.id)).toBe(8000);
  });
});
