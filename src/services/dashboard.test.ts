import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes, cobrancas, cardCobrancas } from '@/db/schema';
import { obterResumoDashboard, contarCobrancasPendentes } from './dashboard';

async function inserirTx(userId: string, o: Partial<typeof transacoes.$inferInsert> = {}) {
  await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoGatewayCents: 0,
    liquidoCents: 9750,
    contraparte: 'Fulano',
    idempotencyKey: `tx-${Math.random()}`,
    ...o,
  });
}

async function inserirCobranca(userId: string, o: Partial<typeof cobrancas.$inferInsert> = {}) {
  await testDb.insert(cobrancas).values({
    userId,
    valorBaseCents: 10000,
    taxaCents: 250,
    liquidoCents: 9750,
    custoGatewayCents: 0,
    status: 'pending',
    expiresAt: new Date(Date.now() + 3600_000),
    ...o,
  });
}

describe('obterResumoDashboard', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna saldo e limite da conta', async () => {
    const { user } = await createUser({ saldo: 50000, dailyLimit: 300000 });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.saldoDisponivelCents).toBe(50000);
    expect(r.dailyLimitCents).toBe(300000);
  });

  it('soma recebido e enviado de hoje (apenas completed, apenas do usuário)', async () => {
    const { user } = await createUser({ dailyLimit: 1000000 });
    const { user: outro } = await createUser();
    const agora = new Date();
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 0, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 5000, taxaCents: 0, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_out', valorBaseCents: 8000, taxaCents: 200, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', estado: 'pending_payment', valorBaseCents: 99999, createdAt: agora });
    await inserirTx(outro.id, { direcao: 'cash_in', valorBaseCents: 99999, createdAt: agora });
    await inserirTx(user.id, { direcao: 'cash_in', valorBaseCents: 99999, taxaCents: 0, createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000) });

    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.recebidoHojeCents).toBe(15000);
    expect(r.enviadoHojeCents).toBe(8200);
    expect(r.qtdRecebidoHoje).toBe(2);
    expect(r.qtdEnviadoHoje).toBe(1);
    expect(r.limiteDiarioRestanteCents).toBe(1000000 - 8200);
  });

  it('limite restante nunca é negativo', async () => {
    const { user } = await createUser({ dailyLimit: 1000 });
    await inserirTx(user.id, { direcao: 'cash_out', valorBaseCents: 5000, taxaCents: 0, createdAt: new Date() });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.limiteDiarioRestanteCents).toBe(0);
  });
});

describe('contarCobrancasPendentes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('conta apenas cobranças pending, não expiradas, do próprio usuário', async () => {
    const { user } = await createUser();
    const { user: outro } = await createUser();

    await inserirCobranca(user.id); // pending, válida
    await inserirCobranca(user.id); // pending, válida
    await inserirCobranca(user.id, { status: 'paid' }); // já paga, não conta
    await inserirCobranca(user.id, { expiresAt: new Date(Date.now() - 3600_000) }); // expirada, não conta
    await inserirCobranca(outro.id); // de outro usuário, não conta

    const count = await contarCobrancasPendentes(testDb, user.id);
    expect(count).toBe(2);
  });

  it('retorna 0 quando não há cobranças', async () => {
    const { user } = await createUser();
    expect(await contarCobrancasPendentes(testDb, user.id)).toBe(0);
  });
});

describe('dashboard saldo pendente de cartão', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('saldoALiberarCents reflete cartão received-não-liberado', async () => {
    const { user } = await createUser({ saldo: 0 });
    await testDb.insert(cardCobrancas).values({
      userId: user.id, valorCents: 10000, taxaCents: 300, liquidoCents: 9700, custoGatewayCents: 348,
      installmentCount: 1, status: 'received', payerName: 'C', payerCpfCnpj: '11144477735',
      payerEmail: 'c@t.com', receivedAt: new Date(), availableAt: new Date(Date.now() + 60_000),
    });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.saldoALiberarCents).toBe(9700);
  });
});
