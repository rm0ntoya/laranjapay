import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { gerarCsvTransacoes } from './relatorios';
import { transacoes } from '@/db/schema';

describe('gerarCsvTransacoes', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera CSV com cabeçalho e uma linha por transação completed no período', async () => {
    const { user } = await createUser({});
    await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_in', estado: 'completed', provider: 'onlyup',
      valorBaseCents: 10000, taxaCents: 500, custoGatewayCents: 200, liquidoCents: 9300,
      idempotencyKey: 'csv-test-1',
    });

    const csv = await gerarCsvTransacoes(testDb, {});
    const linhas = csv.trim().split('\n');
    expect(linhas[0]).toBe('data,usuario_email,direcao,carteira,valor_base_cents,taxa_cents,custo_gateway_cents,liquido_cents,estado');
    expect(linhas.length).toBe(2);
    expect(linhas[1]).toContain('cash_in');
    expect(linhas[1]).toContain('onlyup');
  });

  it('CSV vazio (só cabeçalho) quando não há transações no período', async () => {
    const csv = await gerarCsvTransacoes(testDb, {});
    expect(csv.trim().split('\n').length).toBe(1);
  });
});
