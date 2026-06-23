import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes } from '@/db/schema';
import { obterMetricasAdmin, resolveJanelas } from './metrics';

async function tx(userId: string, over: Partial<typeof transacoes.$inferInsert>) {
  await testDb.insert(transacoes).values({
    userId,
    direcao: over.direcao ?? 'cash_in',
    estado: over.estado ?? 'completed',
    valorBaseCents: over.valorBaseCents ?? 10000,
    taxaCents: over.taxaCents ?? 200,
    custoGatewayCents: over.custoGatewayCents ?? 0,
    liquidoCents: (over.valorBaseCents ?? 10000) - (over.taxaCents ?? 200),
    idempotencyKey: `k-${Math.random()}`,
    createdAt: over.createdAt ?? new Date(),
    contraparte: 'x',
  });
}

describe('admin/metrics', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('agrega entradas, saques, taxas, ticket médio e média de depósito (total)', async () => {
    const { user } = await createUser({ saldo: 50000 });
    await tx(user.id, { direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 200 });
    await tx(user.id, { direcao: 'cash_in', valorBaseCents: 30000, taxaCents: 600 });
    await tx(user.id, { direcao: 'cash_out', valorBaseCents: 20000, taxaCents: 400 });
    await tx(user.id, { direcao: 'cash_in', estado: 'failed', valorBaseCents: 99999 });

    const m = await obterMetricasAdmin(testDb, 'total');
    expect(m.entradasCents).toBe(40000);
    expect(m.saquesCents).toBe(20000);
    expect(m.receitaTaxasCents).toBe(1200);
    expect(m.ticketMedioCents).toBe(20000);
    expect(m.mediaDepositoCents).toBe(20000);
    expect(m.saldoTotalPlataformaCents).toBe(50000);
    expect(m.usuarios.total).toBe(1);
  });

  it('retenção: média de (saque − último depósito anterior) em dias', async () => {
    const { user } = await createUser({});
    const d0 = new Date('2026-06-01T00:00:00Z');
    const d3 = new Date('2026-06-04T00:00:00Z');
    await tx(user.id, { direcao: 'cash_in', createdAt: d0 });
    await tx(user.id, { direcao: 'cash_out', createdAt: d3 });
    const m = await obterMetricasAdmin(testDb, 'total');
    expect(Math.round(m.retencaoMediaDias)).toBe(3);
  });

  it('margem real = receita de taxas − custo BSPay', async () => {
    const { user } = await createUser({});
    await tx(user.id, { direcao: 'cash_in', valorBaseCents: 10000, taxaCents: 300, custoGatewayCents: 100 });
    await tx(user.id, { direcao: 'cash_in', valorBaseCents: 20000, taxaCents: 500, custoGatewayCents: 200 });

    const m = await obterMetricasAdmin(testDb, 'total');
    expect(m.receitaTaxasCents).toBe(800);
    expect(m.custoGatewayCents).toBe(300);
    expect(m.margemRealCents).toBe(500);
  });

  it('resolveJanelas(7d) tem janela atual e anterior de mesmo tamanho', () => {
    const { atual, anterior } = resolveJanelas('7d', new Date('2026-06-16T12:00:00Z'));
    expect(anterior).not.toBeNull();
    const durAtual = atual.fim.getTime() - atual.inicio!.getTime();
    const durAnt = anterior!.fim.getTime() - anterior!.inicio!.getTime();
    expect(durAtual).toBe(durAnt);
  });
});
