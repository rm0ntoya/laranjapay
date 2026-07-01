import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { affiliateCommissions, affiliates, affiliateWithdrawals, users, transacoes, auditLog } from '@/db/schema';
import { criarAfiliado } from './affiliate';
import { creditCashIn } from './ledger';
import { solicitarSaque, aprovarSaque, pagarSaque, recusarSaque } from './affiliate-withdrawal';
import { NotFoundError } from '@/lib/errors';

// Cada comissão de teste (taxaCents 500 - custoGatewayCents 300 = margem 200, a 20% rate
// padrão de criarAfiliado) gera commissionCents = 40. O mínimo de saque é calibrado bem
// abaixo disso para que os testes de "abaixo do mínimo" e "reserva FIFO" sejam
// significativos sem depender de margens artificialmente grandes.
const WITHDRAWAL_MIN_CENTS = 10;

async function atribuirIndicado(referredUserId: string, affiliateId: string) {
  await testDb.update(users).set({ referredByAffiliateId: affiliateId }).where(eq(users.id, referredUserId));
}

/** Cria uma comissão `disponivel` para o afiliado, com o valor de transação informado. */
async function criarComissaoDisponivel(affiliateId: string, opts: { idempotencyKey: string; valorBaseCents: number }) {
  const { user: indicado } = await createUser({ saldo: 0 });
  await atribuirIndicado(indicado.id, affiliateId);

  await creditCashIn(testDb, {
    userId: indicado.id,
    idempotencyKey: opts.idempotencyKey,
    valorBaseCents: opts.valorBaseCents,
    taxaCents: 500,
    custoGatewayCents: 300, provider: 'onlyup',
  });

  const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.userId, indicado.id));
  const [commission] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.transactionId, tx.id));

  const [updated] = await testDb.update(affiliateCommissions)
    .set({ status: 'disponivel' })
    .where(eq(affiliateCommissions.id, commission.id))
    .returning();

  return updated;
}

async function criarAfiliadoAtivo() {
  const { user } = await createUser({});
  return await criarAfiliado(testDb, { userId: user.id });
}

describe('solicitarSaque', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('reserva comissões disponíveis somando até o valor solicitado (FIFO)', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-1', valorBaseCents: 10000 });
    const c2 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-2', valorBaseCents: 10000 });
    const c3 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-3', valorBaseCents: 10000 });

    const total = c1.commissionCents + c2.commissionCents + c3.commissionCents;
    expect(total).toBeGreaterThanOrEqual(WITHDRAWAL_MIN_CENTS);

    // Pede um valor que cobre c1 e c2, mas não precisa de c3.
    const amount = c1.commissionCents + c2.commissionCents;

    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: amount,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    expect(withdrawal.status).toBe('solicitado');
    expect(withdrawal.amountCents).toBe(amount);

    const [updatedC1] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c1.id));
    const [updatedC2] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c2.id));
    const [updatedC3] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c3.id));

    expect(updatedC1.withdrawalId).toBe(withdrawal.id);
    expect(updatedC2.withdrawalId).toBe(withdrawal.id);
    expect(updatedC3.withdrawalId).toBeNull(); // não precisou reservar a terceira
  });

  it('rejeita quando valor está abaixo do mínimo', async () => {
    const affiliate = await criarAfiliadoAtivo();
    await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-min-1', valorBaseCents: 10000 });

    await expect(solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: WITHDRAWAL_MIN_CENTS - 1,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    })).rejects.toMatchObject({ code: 'WITHDRAWAL_BELOW_MIN' });
  });

  it('rejeita quando valor excede a disponível líquida', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-exc-1', valorBaseCents: 10000 });

    await expect(solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents + 100000,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    })).rejects.toMatchObject({ code: 'WITHDRAWAL_EXCEEDS_AVAILABLE' });
  });

  it('rejeita quando afiliado não está ativo', async () => {
    const affiliate = await criarAfiliadoAtivo();
    await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-blocked-1', valorBaseCents: 10000 });
    await testDb.update(affiliates).set({ status: 'blocked' }).where(eq(affiliates.id, affiliate.id));

    await expect(solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: WITHDRAWAL_MIN_CENTS,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    })).rejects.toMatchObject({ code: 'AFFILIATE_NOT_ACTIVE' });
  });

  it('previne dupla reserva: segunda solicitação só usa comissões ainda não reservadas', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-dup-1', valorBaseCents: 10000 });
    const c2 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-dup-2', valorBaseCents: 10000 });

    // Primeira solicitação reserva c1 (e talvez precise de c2 dependendo do valor de c1).
    const w1 = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix-1@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });
    expect(w1.status).toBe('solicitado');

    const [updatedC1] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c1.id));
    expect(updatedC1.withdrawalId).toBe(w1.id);

    // Uma segunda solicitação pedindo mais do que resta livre deve falhar com
    // WITHDRAWAL_EXCEEDS_AVAILABLE, pois c1 já está reservada e não pode ser
    // contada de novo (mesmo que disponivelLiquidaCents bruto ainda a inclua).
    const total = c1.commissionCents + c2.commissionCents;
    await expect(solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: total, // exige mais do que o que resta livre (apenas c2)
      pixKey: 'chave-pix-2@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    })).rejects.toMatchObject({ code: 'WITHDRAWAL_EXCEEDS_AVAILABLE' });

    // Mas uma segunda solicitação usando apenas o valor de c2 (ainda livre) deve funcionar,
    // e não deve tocar em c1 (que já pertence ao primeiro saque).
    const w2 = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c2.commissionCents,
      pixKey: 'chave-pix-3@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });
    expect(w2.status).toBe('solicitado');

    const [finalC1] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c1.id));
    const [finalC2] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c2.id));
    expect(finalC1.withdrawalId).toBe(w1.id); // continua com o primeiro saque
    expect(finalC2.withdrawalId).toBe(w2.id); // foi para o segundo saque
  });

  describe('concorrência real (duas conexões físicas distintas)', () => {
    // `testDb` usa um pool com max:1 (ver src/test/db.ts) — uma única conexão física.
    // Duas chamadas "concorrentes" via testDb seriam serializadas pelo próprio
    // postgres-js na fila de comandos da conexão, sem nunca chegar a competir de
    // verdade dentro do Postgres. Para provar (ou refutar) a corrida real de
    // `solicitarSaque`, precisamos de duas conexões físicas separadas, cada uma
    // podendo abrir sua própria transação simultaneamente.
    let concurrentSql: ReturnType<typeof postgres>;
    let concurrentDb: ReturnType<typeof drizzle>;

    beforeAll(() => {
      const url = process.env.DATABASE_URL_TEST;
      if (!url) throw new Error('DATABASE_URL_TEST not set');
      concurrentSql = postgres(url, { max: 8 });
      concurrentDb = drizzle(concurrentSql);
    });

    afterAll(async () => {
      await concurrentSql.end();
    });

    it('N solicitações concorrentes para o mesmo afiliado não fazem double-reserva de comissões', async () => {
      // Usamos N=8 chamadas concorrentes (não apenas 2) em conexões físicas distintas
      // para tornar a colisão estatisticamente quase certa mesmo com uma janela de
      // corrida estreita (queries locais no Postgres de teste são sub-milissegundo, então
      // duas chamadas isoladas raramente interleavam na prática — com 8 competindo pelo
      // mesmo afiliado, a chance de pelo menos duas caírem dentro da janela
      // leitura-sem-lock/escrita sobe muito).
      const N = 8;
      const affiliate = await criarAfiliadoAtivo();

      // Cria N comissões de R$0,40 cada disponíveis (commissionCents = 40 cada,
      // conforme calibração do harness — ver comentário no topo do arquivo).
      const commissions = [];
      for (let i = 0; i < N; i++) {
        commissions.push(await criarComissaoDisponivel(affiliate.id, {
          idempotencyKey: `w-conc-${i}`,
          valorBaseCents: 10000,
        }));
      }
      const unit = commissions[0].commissionCents;
      const poolTotal = commissions.reduce((acc, c) => acc + c.commissionCents, 0);
      expect(poolTotal).toBe(unit * N);

      // Cada solicitação concorrente pede metade do pool (N/2 unidades). Com N
      // solicitações disputando o mesmo pool, no máximo 2 podem ser satisfeitas sem
      // overlap. Se a corrida existir (sem o lock), múltiplas podem "passar" a checagem
      // de disponível ao mesmo tempo e reservar linhas sobrepostas via last-writer-wins
      // no UPDATE final, deixando saques "bem-sucedidos" sub-colateralizados.
      const amountPerRequest = unit * Math.floor(N / 2);

      const connDbs = Array.from({ length: N }, (_, i) =>
        (i % 2 === 0 ? (concurrentDb as unknown as typeof testDb) : testDb));

      const results = await Promise.allSettled(
        connDbs.map((connDb, i) => solicitarSaque(connDb, {
          affiliateId: affiliate.id,
          amountCents: amountPerRequest,
          pixKey: `concorrente-${i}@test.com`,
          withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
        })),
      );

      const successes = results.filter(
        (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof solicitarSaque>>> => r.status === 'fulfilled',
      );

      // Com o lock corrigido: no máximo `Math.floor(poolTotal / amountPerRequest)`
      // solicitações podem ser satisfeitas sem overlap — aqui, no máximo 2 (já que
      // amountPerRequest = metade do pool). Nunca pode haver mais sucessos do que o pool
      // suporta sem overlap.
      const maxPossibleSuccesses = Math.floor(poolTotal / amountPerRequest);
      expect(successes.length).toBeLessThanOrEqual(maxPossibleSuccesses);

      // Prova definitiva de ausência de double-reserva: para CADA solicitação que
      // reportou sucesso, a soma de commissionCents das linhas AINDA vinculadas a ela
      // (via withdrawalId) precisa ser >= amountCents que ela informa ter reservado. Se a
      // corrida tivesse ocorrido, uma transação concorrente posterior teria roubado
      // (sobrescrito withdrawalId) algumas das linhas que uma transação anterior pensava
      // ter reservado, e essa soma ficaria menor que amountCents — o saque "bem-sucedido"
      // ficaria sub-colateralizado sem nunca lançar erro.
      for (const success of successes) {
        const successWithdrawal = success.value;
        const linkedRows = await testDb.select().from(affiliateCommissions)
          .where(eq(affiliateCommissions.withdrawalId, successWithdrawal.id));
        const linkedSum = linkedRows.reduce((acc, r) => acc + r.commissionCents, 0);
        expect(linkedSum).toBeGreaterThanOrEqual(successWithdrawal.amountCents);
      }

      // E a soma TOTAL de comissões reservadas por QUALQUER saque deste afiliado nunca
      // pode exceder o pool total disponível (prova agregada contra double-spend).
      const allReserved = await testDb.select().from(affiliateCommissions)
        .where(eq(affiliateCommissions.affiliateId, affiliate.id));
      const totalReservedSum = allReserved
        .filter((r) => r.withdrawalId !== null)
        .reduce((acc, r) => acc + r.commissionCents, 0);
      expect(totalReservedSum).toBeLessThanOrEqual(poolTotal);
    });
  });
});

describe('aprovarSaque', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('transiciona solicitado -> aprovado e grava audit log', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-aprov-1', valorBaseCents: 10000 });
    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    const { user: admin } = await createUser({});
    await aprovarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id });

    const [updated] = await testDb.select().from(affiliateWithdrawals).where(eq(affiliateWithdrawals.id, withdrawal.id));
    expect(updated.status).toBe('aprovado');
    expect(updated.approvedAt).not.toBeNull();

    const logs = await testDb.select().from(auditLog).where(eq(auditLog.entityId, withdrawal.id));
    expect(logs.length).toBe(1);
    expect(logs[0].action).toBe('affiliate.withdrawal.aprovar');
  });

  it('lança NotFoundError se o saque não está em estado solicitado', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-aprov-2', valorBaseCents: 10000 });
    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    const { user: admin } = await createUser({});
    await aprovarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id });

    await expect(aprovarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('pagarSaque', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('marca saque como pago e comissões vinculadas como paga, com paidAt setado', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-pag-1', valorBaseCents: 10000 });
    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    const { user: admin } = await createUser({});
    await aprovarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id });
    await pagarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id });

    const [updatedWithdrawal] = await testDb.select().from(affiliateWithdrawals).where(eq(affiliateWithdrawals.id, withdrawal.id));
    expect(updatedWithdrawal.status).toBe('pago');
    expect(updatedWithdrawal.paidAt).not.toBeNull();

    const [updatedC1] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c1.id));
    expect(updatedC1.status).toBe('paga');
    expect(updatedC1.paidAt).not.toBeNull();

    const logs = await testDb.select().from(auditLog).where(eq(auditLog.entityId, withdrawal.id));
    expect(logs.some((l) => l.action === 'affiliate.withdrawal.pagar')).toBe(true);
  });

  it('lança NotFoundError se o saque não está aprovado', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-pag-2', valorBaseCents: 10000 });
    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    const { user: admin } = await createUser({});
    await expect(pagarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('recusarSaque', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('marca saque como recusado com reason e libera comissões vinculadas', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-rec-1', valorBaseCents: 10000 });
    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    const { user: admin } = await createUser({});
    await recusarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id, reason: 'dados bancários inválidos' });

    const [updatedWithdrawal] = await testDb.select().from(affiliateWithdrawals).where(eq(affiliateWithdrawals.id, withdrawal.id));
    expect(updatedWithdrawal.status).toBe('recusado');
    expect(updatedWithdrawal.rejectedReason).toBe('dados bancários inválidos');

    const [updatedC1] = await testDb.select().from(affiliateCommissions).where(eq(affiliateCommissions.id, c1.id));
    expect(updatedC1.status).toBe('disponivel');
    expect(updatedC1.withdrawalId).toBeNull();

    const logs = await testDb.select().from(auditLog).where(eq(auditLog.entityId, withdrawal.id));
    expect(logs.some((l) => l.action === 'affiliate.withdrawal.recusar' && l.reason === 'dados bancários inválidos')).toBe(true);
  });

  it('lança NotFoundError se o saque já não está em estado solicitado', async () => {
    const affiliate = await criarAfiliadoAtivo();
    const c1 = await criarComissaoDisponivel(affiliate.id, { idempotencyKey: 'w-rec-2', valorBaseCents: 10000 });
    const withdrawal = await solicitarSaque(testDb, {
      affiliateId: affiliate.id,
      amountCents: c1.commissionCents,
      pixKey: 'chave-pix@test.com',
      withdrawalMinCents: WITHDRAWAL_MIN_CENTS,
    });

    const { user: admin } = await createUser({});
    await aprovarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id });

    await expect(recusarSaque(testDb, { withdrawalId: withdrawal.id, adminUserId: admin.id, reason: 'tarde demais' }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});

