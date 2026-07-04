import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes, ledgerEntries, cobrancas, paymentLinks, apiApps } from '@/db/schema';
import { obterRelatorio, obterAnalyticsRelatorio } from './relatorios';
import { DomainError } from '@/lib/errors';

async function inserirTx(
  userId: string,
  contaId: string,
  overrides: Partial<typeof transacoes.$inferInsert> = {},
  ledgerDeltas: number[] = [],
) {
  const [tx] = await testDb.insert(transacoes).values({
    userId,
    direcao: 'cash_in',
    estado: 'completed',
    valorBaseCents: 10000,
    taxaCents: 250,
    custoGatewayCents: 0,
    liquidoCents: 9750,
    idempotencyKey: `tx-${Math.random()}`,
    ...overrides,
  }).returning();

  for (const valorCents of ledgerDeltas) {
    await testDb.insert(ledgerEntries).values({
      contaId, transacaoId: tx.id, categoria: 'bruto', valorCents,
      createdAt: tx.createdAt,
    });
  }
  return tx;
}

const D = (s: string) => new Date(`${s}T12:00:00.000Z`); // meio-dia UTC = 09:00 SP, mesmo dia civil

describe('obterRelatorio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('aggregates entradas/saidas/saldo per day within an explicit range, zero-filling empty days', async () => {
    const { user, conta } = await createUser();

    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, liquidoCents: 9750,
      createdAt: D('2026-06-01'),
    }, [9750]);

    await inserirTx(user.id, conta.id, {
      direcao: 'cash_out', estado: 'completed',
      valorBaseCents: 5000, taxaCents: 100, liquidoCents: -5100,
      createdAt: D('2026-06-03'),
    }, [-5100]);

    const result = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-03', agrupamento: 'dia',
    });

    expect(result.serie).toEqual([
      { periodo: '2026-06-01', entradasCents: 10000, saidasCents: 0, saldoCents: 9750 },
      { periodo: '2026-06-02', entradasCents: 0, saidasCents: 0, saldoCents: 9750 },
      { periodo: '2026-06-03', entradasCents: 0, saidasCents: 5100, saldoCents: 4650 },
    ]);
    expect(result.totalTaxasCents).toBe(350);
    expect(result.volumeCents).toBe(15000);
    expect(result.totalTransacoes).toBe(2);
    expect(result.ticketMedioCents).toBe(7500);
  });

  it('includes a baseline saldo from ledger entries before the period start', async () => {
    const { user, conta } = await createUser();

    // entrada anterior ao período: já compõe o saldo inicial
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 20000, taxaCents: 500, liquidoCents: 19500,
      createdAt: D('2026-05-20'),
    }, [19500]);

    const result = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-01', agrupamento: 'dia',
    });

    expect(result.serie).toEqual([
      { periodo: '2026-06-01', entradasCents: 0, saidasCents: 0, saldoCents: 19500 },
    ]);
  });

  it('groups by week (Monday start) and by month', async () => {
    const { user, conta } = await createUser();

    // 2026-06-01 é uma segunda-feira; 2026-06-08 é a próxima segunda
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 1000, taxaCents: 0, liquidoCents: 1000,
      createdAt: D('2026-06-02'), // mesma semana de 06-01
    }, [1000]);
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 2000, taxaCents: 0, liquidoCents: 2000,
      createdAt: D('2026-06-09'), // semana seguinte
    }, [2000]);

    const porSemana = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-09', agrupamento: 'semana',
    });
    expect(porSemana.serie.map((p) => p.periodo)).toEqual(['2026-06-01', '2026-06-08']);
    expect(porSemana.serie[0].entradasCents).toBe(1000);
    expect(porSemana.serie[1].entradasCents).toBe(2000);

    const porMes = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-09', agrupamento: 'mes',
    });
    expect(porMes.serie.map((p) => p.periodo)).toEqual(['2026-06']);
    expect(porMes.serie[0].entradasCents).toBe(3000);
  });

  it('defaults to a 30-day window ending today (America/Sao_Paulo) when no filters given', async () => {
    const { user } = await createUser();
    const result = await obterRelatorio(testDb, user.id, {});
    expect(result.serie).toHaveLength(30);
  });

  it('only considers estado="completed" transactions', async () => {
    const { user, conta } = await createUser();
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'processing',
      valorBaseCents: 10000, taxaCents: 250, liquidoCents: 9750,
      createdAt: D('2026-06-01'),
    });

    const result = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-01', agrupamento: 'dia',
    });
    expect(result.serie[0].entradasCents).toBe(0);
    expect(result.totalTransacoes).toBe(0);
  });

  it('throws INVALID_PERIOD when ate is before de', async () => {
    const { user } = await createUser();
    await expect(obterRelatorio(testDb, user.id, { de: '2026-06-10', ate: '2026-06-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });

  it('throws INVALID_PERIOD for malformed dates', async () => {
    const { user } = await createUser();
    await expect(obterRelatorio(testDb, user.id, { de: 'not-a-date', ate: '2026-06-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });

  it('throws INVALID_AGRUPAMENTO for an unknown grouping', async () => {
    const { user } = await createUser();
    // @ts-expect-error - testando valor inválido
    await expect(obterRelatorio(testDb, user.id, { agrupamento: 'ano' }))
      .rejects.toMatchObject({ code: 'INVALID_AGRUPAMENTO' });
  });
});

describe('obterAnalyticsRelatorio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('agrupa volume e quantidade por carteira (provider), todas as direções', async () => {
    const { user, conta } = await createUser();

    await inserirTx(user.id, conta.id, { direcao: 'cash_in', provider: 'onlyup', valorBaseCents: 10000, createdAt: D('2026-06-01') });
    await inserirTx(user.id, conta.id, { direcao: 'cash_out', provider: 'onlyup', valorBaseCents: 3000, createdAt: D('2026-06-02') });
    await inserirTx(user.id, conta.id, { direcao: 'cash_in', provider: 'ggpix', valorBaseCents: 5000, createdAt: D('2026-06-01') });

    const r = await obterAnalyticsRelatorio(testDb, user.id, { de: '2026-06-01', ate: '2026-06-03' });

    expect(r.walletBreakdown).toEqual([
      { provider: 'onlyup', valorCents: 13000, qtd: 2 },
      { provider: 'ggpix', valorCents: 5000, qtd: 1 },
    ]);
  });

  it('classifica origem de cash-in: link de pagamento, cobrança avulsa, API e outro (sem cobrança)', async () => {
    const { user, conta } = await createUser();

    const [link] = await testDb.insert(paymentLinks).values({
      userId: user.id, slug: `slug-${Math.random()}`, title: 'Link teste', priceMode: 'fixed',
    }).returning();

    const [app] = await testDb.insert(apiApps).values({
      userId: user.id, name: 'App teste', clientId: `client-${Math.random()}`,
      secretHash: 'x', signingKeyHash: 'x',
    }).returning();

    const txLink = await inserirTx(user.id, conta.id, { direcao: 'cash_in', valorBaseCents: 1000, createdAt: D('2026-06-01') });
    await testDb.insert(cobrancas).values({
      userId: user.id, valorBaseCents: 1000, taxaCents: 0, liquidoCents: 1000, custoGatewayCents: 0,
      status: 'paid', expiresAt: new Date(Date.now() + 3600_000),
      transacaoId: txLink.id, paymentLinkId: link.id,
    });

    const txCobranca = await inserirTx(user.id, conta.id, { direcao: 'cash_in', valorBaseCents: 2000, createdAt: D('2026-06-01') });
    await testDb.insert(cobrancas).values({
      userId: user.id, valorBaseCents: 2000, taxaCents: 0, liquidoCents: 2000, custoGatewayCents: 0,
      status: 'paid', expiresAt: new Date(Date.now() + 3600_000),
      transacaoId: txCobranca.id,
    });

    const txApi = await inserirTx(user.id, conta.id, { direcao: 'cash_in', valorBaseCents: 4000, createdAt: D('2026-06-01') });
    await testDb.insert(cobrancas).values({
      userId: user.id, valorBaseCents: 4000, taxaCents: 0, liquidoCents: 4000, custoGatewayCents: 0,
      status: 'paid', expiresAt: new Date(Date.now() + 3600_000),
      transacaoId: txApi.id, apiAppId: app.id,
    });

    // cash-in sem cobrança associada (ex.: dado legado/seed)
    await inserirTx(user.id, conta.id, { direcao: 'cash_in', valorBaseCents: 500, createdAt: D('2026-06-01') });

    // cash-out não entra no breakdown de origem
    await inserirTx(user.id, conta.id, { direcao: 'cash_out', valorBaseCents: 999999, createdAt: D('2026-06-01') });

    const r = await obterAnalyticsRelatorio(testDb, user.id, { de: '2026-06-01', ate: '2026-06-01' });

    expect(r.origemBreakdown).toEqual(expect.arrayContaining([
      { origem: 'api', valorCents: 4000, qtd: 1 },
      { origem: 'cobranca', valorCents: 2000, qtd: 1 },
      { origem: 'link', valorCents: 1000, qtd: 1 },
      { origem: 'outro', valorCents: 500, qtd: 1 },
    ]));
    expect(r.origemBreakdown).toHaveLength(4);
    const totalOrigem = r.origemBreakdown.reduce((s, o) => s + o.valorCents, 0);
    expect(totalOrigem).toBe(7500); // não inclui o cash-out de 999999
  });

  it('retorna as top contrapartes por volume, com quebra cash-in/cash-out, respeitando topN e ignorando contraparte vazia', async () => {
    const { user, conta } = await createUser();

    await inserirTx(user.id, conta.id, { direcao: 'cash_in', contraparte: 'Fulano', valorBaseCents: 10000, createdAt: D('2026-06-01') });
    await inserirTx(user.id, conta.id, { direcao: 'cash_out', contraparte: 'Fulano', valorBaseCents: 3000, createdAt: D('2026-06-02') });
    await inserirTx(user.id, conta.id, { direcao: 'cash_in', contraparte: 'Beltrano', valorBaseCents: 50000, createdAt: D('2026-06-01') });
    await inserirTx(user.id, conta.id, { direcao: 'cash_in', contraparte: 'Ciclano', valorBaseCents: 100, createdAt: D('2026-06-01') });
    await inserirTx(user.id, conta.id, { direcao: 'cash_in', contraparte: null, valorBaseCents: 999999, createdAt: D('2026-06-01') });

    const r = await obterAnalyticsRelatorio(testDb, user.id, { de: '2026-06-01', ate: '2026-06-02' }, 2);

    expect(r.topContrapartes).toEqual([
      { contraparte: 'Beltrano', valorCents: 50000, qtd: 1, cashInCents: 50000, cashOutCents: 0 },
      { contraparte: 'Fulano', valorCents: 13000, qtd: 2, cashInCents: 10000, cashOutCents: 3000 },
    ]);
  });

  it('não vaza dados de outro usuário', async () => {
    const { user, conta } = await createUser();
    const { user: outro, conta: contaOutro } = await createUser();

    await inserirTx(user.id, conta.id, { direcao: 'cash_in', contraparte: 'Meu Cliente', valorBaseCents: 1000, createdAt: D('2026-06-01') });
    await inserirTx(outro.id, contaOutro.id, { direcao: 'cash_in', contraparte: 'Cliente Alheio', provider: 'ggpix', valorBaseCents: 999999, createdAt: D('2026-06-01') });

    const r = await obterAnalyticsRelatorio(testDb, user.id, { de: '2026-06-01', ate: '2026-06-01' });

    expect(r.walletBreakdown).toEqual([{ provider: 'onlyup', valorCents: 1000, qtd: 1 }]);
    expect(r.topContrapartes).toEqual([{ contraparte: 'Meu Cliente', valorCents: 1000, qtd: 1, cashInCents: 1000, cashOutCents: 0 }]);
  });

  it('throws INVALID_PERIOD quando a data final vem antes da inicial', async () => {
    const { user } = await createUser();
    await expect(obterAnalyticsRelatorio(testDb, user.id, { de: '2026-06-10', ate: '2026-06-01' }))
      .rejects.toMatchObject({ code: 'INVALID_PERIOD' });
  });
});
