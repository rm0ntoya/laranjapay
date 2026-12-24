import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes, ledgerEntries, cobrancas, paymentLinks, apiApps, cardCobrancas } from '@/db/schema';
import { obterRelatorio, obterAnalyticsRelatorio, obterRelatorioCartao } from './relatorios';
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

// --- Cartão ------------------------------------------------------------------------------
// Vendas no cartão não passam por `transacoes`, então precisam de agregação própria: sem ela
// o relatório ignora o cartão inteiro até o cron liberar (D+32), e nunca mostra recusadas.

async function inserirVendaCartao(
  userId: string,
  overrides: Partial<typeof cardCobrancas.$inferInsert> = {},
) {
  const [c] = await testDb.insert(cardCobrancas).values({
    userId,
    valorCents: 10000,
    taxaCents: 500,
    liquidoCents: 9500,
    custoGatewayCents: 300,
    installmentCount: 1,
    status: 'confirmed',
    payerName: 'Comprador',
    payerCpfCnpj: '11144477735',
    payerEmail: 'c@t.com',
    asaasPaymentId: `pay_${Math.random().toString(36).slice(2)}`,
    ...overrides,
  }).returning();
  return c;
}

describe('obterRelatorioCartao', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  const janela = { de: '2020-01-01', ate: '2099-12-31' };

  it('sem vendas devolve zeros (e não divide por zero na taxa)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.totalTentativas).toBe(0);
    expect(r.taxaAprovacaoPct).toBe(0);
    expect(r.taxaRecusaPct).toBe(0);
    expect(r.ticketMedioCents).toBe(0);
    expect(r.porStatus).toEqual([]);
  });

  it('calcula a taxa de aprovação sobre TODAS as tentativas, incluindo recusadas', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'confirmed' });
    await inserirVendaCartao(user.id, { status: 'received' });
    await inserirVendaCartao(user.id, { status: 'refused', refusedReason: 'Saldo insuficiente' });
    await inserirVendaCartao(user.id, { status: 'refused', refusedReason: 'Saldo insuficiente' });

    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.totalTentativas).toBe(4);
    expect(r.qtdAprovadas).toBe(2);
    expect(r.qtdRecusadas).toBe(2);
    expect(r.taxaAprovacaoPct).toBe(50);
    expect(r.taxaRecusaPct).toBe(50);
  });

  it('só soma volume/taxas das aprovadas — recusada não é faturamento', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'confirmed', valorCents: 10000, taxaCents: 500, liquidoCents: 9500 });
    await inserirVendaCartao(user.id, { status: 'refused', valorCents: 99900, taxaCents: 9999, liquidoCents: 89901 });

    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.volumeAprovadoCents).toBe(10000);
    expect(r.liquidoAprovadoCents).toBe(9500);
    expect(r.taxasCents).toBe(500);
    expect(r.ticketMedioCents).toBe(10000);
  });

  it('"a liberar" exclui o que o cron já creditou no saldo', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'confirmed', liquidoCents: 9500 });
    await inserirVendaCartao(user.id, { status: 'received', liquidoCents: 8000 });
    await inserirVendaCartao(user.id, { status: 'received', liquidoCents: 7000, releasedAt: new Date() });

    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.aLiberarCents).toBe(17500); // 9500 + 8000; a liberada não entra
    expect(r.porStatus.find((s) => s.status === 'liberadas')?.qtd).toBe(1);
    expect(r.porStatus.find((s) => s.status === 'liquidadas')?.qtd).toBe(1);
    expect(r.porStatus.find((s) => s.status === 'aprovadas')?.qtd).toBe(1);
  });

  it('estorno/chargeback sai das aprovadas', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'confirmed' });
    await inserirVendaCartao(user.id, { status: 'chargeback' });
    await inserirVendaCartao(user.id, { status: 'refunded' });

    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.qtdAprovadas).toBe(1);
    expect(r.qtdEstornadas).toBe(2);
    expect(r.porStatus.find((s) => s.status === 'estornadas')?.qtd).toBe(2);
  });

  it('agrupa motivos de recusa, do mais comum ao menos', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'refused', refusedReason: 'Cartão sem limite' });
    await inserirVendaCartao(user.id, { status: 'refused', refusedReason: 'Cartão sem limite' });
    await inserirVendaCartao(user.id, { status: 'refused', refusedReason: 'Dados inválidos' });
    await inserirVendaCartao(user.id, { status: 'refused', refusedReason: null });

    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.topMotivosRecusa[0]).toEqual({ motivo: 'Cartão sem limite', qtd: 2 });
    expect(r.topMotivosRecusa.map((m) => m.motivo)).toContain('Não informado pela adquirente');
  });

  it('agrupa por parcelamento, só aprovadas, em ordem crescente', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'confirmed', installmentCount: 3 });
    await inserirVendaCartao(user.id, { status: 'confirmed', installmentCount: 1 });
    await inserirVendaCartao(user.id, { status: 'confirmed', installmentCount: 1 });
    await inserirVendaCartao(user.id, { status: 'refused', installmentCount: 12 });

    const r = await obterRelatorioCartao(testDb, user.id, janela);

    expect(r.porParcelamento.map((p) => p.installmentCount)).toEqual([1, 3]);
    expect(r.porParcelamento[0].qtd).toBe(2);
  });

  it('não vaza vendas de outro usuário', async () => {
    const { user: a } = await createUser({ saldo: 0 });
    const { user: b } = await createUser({ saldo: 0 });
    await inserirVendaCartao(a.id, { status: 'confirmed' });
    await inserirVendaCartao(b.id, { status: 'confirmed' });
    await inserirVendaCartao(b.id, { status: 'refused' });

    const r = await obterRelatorioCartao(testDb, a.id, janela);
    expect(r.totalTentativas).toBe(1);
  });

  it('respeita a janela de datas', async () => {
    const { user } = await createUser({ saldo: 0 });
    await inserirVendaCartao(user.id, { status: 'confirmed', createdAt: new Date('2024-06-15T12:00:00Z') });
    await inserirVendaCartao(user.id, { status: 'confirmed', createdAt: new Date('2024-01-01T12:00:00Z') });

    const r = await obterRelatorioCartao(testDb, user.id, { de: '2024-06-01', ate: '2024-06-30' });
    expect(r.totalTentativas).toBe(1);
  });

  it('rejeita período invertido', async () => {
    const { user } = await createUser({ saldo: 0 });
    await expect(
      obterRelatorioCartao(testDb, user.id, { de: '2024-06-30', ate: '2024-06-01' }),
    ).rejects.toThrow(DomainError);
  });
});
