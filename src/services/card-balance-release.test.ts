import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq, sql } from 'drizzle-orm';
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

  // ── regressão: migration 0078 (backfill linhas `received` legadas, pré-feature) ────────────
  //
  // Antes desta feature (hold + liberação por cron), `card_cobrancas.status='received'` já
  // era creditado IMEDIATAMENTE ao vendedor. Essas linhas legadas têm released_at IS NULL e
  // available_at IS NULL (colunas não existiam quando foram criadas). Sem o backfill da
  // migration 0078 (`UPDATE card_cobrancas SET released_at = received_at WHERE status =
  // 'received' AND released_at IS NULL AND available_at IS NULL`), getSaldoPendenteCartao as
  // contaria pra sempre como "Saldo Pendente" (dinheiro que já está disponível, contado de
  // novo) e o cron nunca as liberaria (available_at IS NULL nunca satisfaz `<= now()`).
  it('linha legada (released_at e available_at NULL, simulando pré-migration) some do saldo pendente após o backfill da migration 0078', async () => {
    const { user } = await createUser({ saldo: 0 });
    // Simula o estado ANTES do backfill: status='received', released_at/available_at NULL.
    const [legacy] = await testDb.insert(cardCobrancas).values({
      userId: user.id, valorCents: 10000, taxaCents: 300, liquidoCents: 9700, custoGatewayCents: 348,
      installmentCount: 1, status: 'received', payerName: 'Legado', payerCpfCnpj: '11144477735',
      payerEmail: 'legado@t.com', asaasPaymentId: 'pay_legacy_1', receivedAt: new Date(Date.now() - 30 * 86_400_000),
      availableAt: null, releasedAt: null,
    }).returning();

    // Sem o backfill: conta como pendente pra sempre.
    expect(await getSaldoPendenteCartao(testDb, user.id)).toBe(9700);
    // Cron não libera (available_at IS NULL nunca <= now()).
    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(0);

    // Aplica exatamente a lógica de backfill da migration 0078 (data-migration não é
    // re-executada por `ensureMigrated()` em cada teste — ela já rodou uma vez no schema
    // de teste; aqui reproduzimos o efeito da UPDATE pra provar que ele resolve o caso).
    await testDb.execute(sql`
      UPDATE card_cobrancas SET released_at = received_at
      WHERE status = 'received' AND released_at IS NULL AND available_at IS NULL
    `);

    // Após o backfill: released_at setado → exclui do saldo pendente, e o cron continua
    // não tocando na linha (released_at IS NOT NULL a exclui do claim também).
    expect(await getSaldoPendenteCartao(testDb, user.id)).toBe(0);
    const [after] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, legacy.id));
    expect(after.releasedAt).not.toBeNull();
    expect(after.releasedAt!.getTime()).toBe(after.receivedAt!.getTime());
  });
});
