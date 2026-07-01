import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes } from '@/db/schema';
import { listarTransacoesAdmin, obterTransacaoAdmin, movimentadoPorCarteira } from './transacoes';

async function inserirTx(userId: string, overrides: Partial<typeof transacoes.$inferInsert> = {}) {
  const [tx] = await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoGatewayCents: 0,
    liquidoCents: 9750,
    contraparte: 'Fulano',
    provider: 'onlyup',
    idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  }).returning();
  return tx;
}

describe('listarTransacoesAdmin', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lista transações de TODOS os usuários, com dados do usuário juntados', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    await inserirTx(a.id);
    await inserirTx(b.id);

    const result = await listarTransacoesAdmin(testDb, {});
    expect(result.total).toBe(2);
    expect(result.items.map((i) => i.usuarioEmail).sort()).toEqual([a.email, b.email].sort());
  });

  it('filtra por userId, direcao, estado e provider', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    await inserirTx(user.id, { direcao: 'cash_in', estado: 'completed', provider: 'onlyup' });
    await inserirTx(user.id, { direcao: 'cash_out', estado: 'failed', provider: 'ggpix' });
    await inserirTx(other.id, { direcao: 'cash_in', estado: 'completed', provider: 'onlyup' });

    const soDoUsuario = await listarTransacoesAdmin(testDb, { userId: user.id });
    expect(soDoUsuario.total).toBe(2);

    const cashInOnlyup = await listarTransacoesAdmin(testDb, { direcao: 'cash_in', provider: 'onlyup' });
    expect(cashInOnlyup.total).toBe(2);

    const falhas = await listarTransacoesAdmin(testDb, { estado: 'failed' });
    expect(falhas.total).toBe(1);
  });

  it('busca por email/nome do usuário além da contraparte', async () => {
    const { user } = await createUser();
    await inserirTx(user.id, { contraparte: 'Loja XPTO' });

    const porEmail = await listarTransacoesAdmin(testDb, { busca: user.email.slice(0, 5) });
    expect(porEmail.total).toBe(1);

    const porContraparte = await listarTransacoesAdmin(testDb, { busca: 'XPTO' });
    expect(porContraparte.total).toBe(1);
  });
});

describe('obterTransacaoAdmin', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna a transação de qualquer usuário (visão admin, sem escopo por dono)', async () => {
    const { user } = await createUser();
    const tx = await inserirTx(user.id);
    const found = await obterTransacaoAdmin(testDb, tx.id);
    expect(found?.id).toBe(tx.id);
    expect(found?.usuarioEmail).toBe(user.email);
  });

  it('retorna null pra id inexistente ou mal formado', async () => {
    expect(await obterTransacaoAdmin(testDb, 'nao-e-uuid')).toBeNull();
  });
});

describe('movimentadoPorCarteira', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('soma líquido de cash_in e subtrai cash_out, agrupado por provider — só estados confirmados/concluídos', async () => {
    const { user } = await createUser();
    // liquidoCents já vem assinado (positivo no cash_in, negativo no cash_out — convenção real
    // usada por debitCashOut/creditCashIn em services/ledger.ts).
    await inserirTx(user.id, { provider: 'onlyup', direcao: 'cash_in', estado: 'completed', liquidoCents: 1000 });
    await inserirTx(user.id, { provider: 'onlyup', direcao: 'cash_out', estado: 'confirmed', liquidoCents: -300 });
    await inserirTx(user.id, { provider: 'ggpix', direcao: 'cash_in', estado: 'completed', liquidoCents: 500 });
    await inserirTx(user.id, { provider: 'onlyup', direcao: 'cash_in', estado: 'pending_payment', liquidoCents: 9999 });

    const result = await movimentadoPorCarteira(testDb, user.id);
    expect(result.onlyup).toBe(700); // 1000 - 300, ignora o pending
    expect(result.ggpix).toBe(500);
  });
});
