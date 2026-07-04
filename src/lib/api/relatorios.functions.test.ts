import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes, ledgerEntries } from '@/db/schema';
import { obterRelatorio } from '@/services/relatorios';
import { centsToReais } from '@/adapters/money';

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

const DIA_MS = 24 * 60 * 60 * 1000;
const SP_OFFSET_MS = 3 * 60 * 60 * 1000; // America/Sao_Paulo é UTC-3 fixo (mesma constante do serviço)

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Converte 'yyyy-mm-dd' -> 'dd/mm' e 'yyyy-mm' -> 'mm/yyyy' (mesma lógica do fn). */
function formatPeriodoLabel(periodo: string): string {
  const parts = periodo.split('-');
  if (parts.length === 3) {
    const [, mm, dd] = parts;
    return `${dd}/${mm}`;
  }
  const [yyyy, mm] = parts;
  return `${mm}/${yyyy}`;
}

describe('relatorios.functions (service-level behavior backing getRelatoriosFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('builds reportData/saldoData/summary in reais (not cents), shaped for the UI', async () => {
    const { user, conta } = await createUser({ saldo: 0 });

    // dia 1: cash_in de R$ 100,00 (taxa R$ 2,50), credita líquido no ledger
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, liquidoCents: 9750,
      createdAt: D('2026-06-01'),
    }, [9750]);

    // dia 3: cash_out de R$ 50,00 (taxa R$ 1,00), debita líquido no ledger
    await inserirTx(user.id, conta.id, {
      direcao: 'cash_out', estado: 'completed',
      valorBaseCents: 5000, taxaCents: 100, liquidoCents: -5100,
      createdAt: D('2026-06-03'),
    }, [-5100]);

    const resultado = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-03', agrupamento: 'dia',
    });

    // mapeamento feito pelo fn
    const reportData = resultado.serie.map((p) => ({
      dia: formatPeriodoLabel(p.periodo),
      entradas: round2(centsToReais(p.entradasCents)),
      saidas: round2(centsToReais(p.saidasCents)),
    }));
    const saldoData = resultado.serie.map((p) => ({
      dia: formatPeriodoLabel(p.periodo),
      saldo: round2(centsToReais(p.saldoCents)),
    }));
    const summary = {
      volume: round2(centsToReais(resultado.volumeCents)),
      taxas: round2(centsToReais(resultado.totalTaxasCents)),
      ticketMedio: round2(centsToReais(resultado.ticketMedioCents)),
      totalTransacoes: resultado.totalTransacoes,
    };

    // shape esperado pela UI: {dia, entradas, saidas}[] e {dia, saldo}[]
    expect(reportData).toHaveLength(3);
    for (const d of reportData) {
      expect(d).toMatchObject({
        dia: expect.stringMatching(/^\d{2}\/\d{2}$/),
        entradas: expect.any(Number),
        saidas: expect.any(Number),
      });
    }

    // valores em reais, não centavos
    expect(reportData[0]).toEqual({ dia: '01/06', entradas: 100, saidas: 0 });
    expect(reportData[1]).toEqual({ dia: '02/06', entradas: 0, saidas: 0 });
    expect(reportData[2]).toEqual({ dia: '03/06', entradas: 0, saidas: 51 });

    expect(saldoData).toHaveLength(3);
    expect(saldoData[0]).toEqual({ dia: '01/06', saldo: 97.5 });
    expect(saldoData[1]).toEqual({ dia: '02/06', saldo: 97.5 });
    expect(saldoData[2]).toEqual({ dia: '03/06', saldo: 46.5 });

    // summary em reais
    expect(summary.volume).toBe(150); // 100 + 50
    expect(summary.taxas).toBe(3.5); // 2.50 + 1.00
    expect(summary.totalTransacoes).toBe(2);
    expect(summary.ticketMedio).toBe(75); // (10000+5000)/2 cents -> 75 reais
  });

  it('returns zero-filled series and zeroed summary for a fresh user with no activity', async () => {
    const { user } = await createUser({ saldo: 0 });

    const resultado = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-02', agrupamento: 'dia',
    });

    const reportData = resultado.serie.map((p) => ({
      dia: formatPeriodoLabel(p.periodo),
      entradas: round2(centsToReais(p.entradasCents)),
      saidas: round2(centsToReais(p.saidasCents)),
    }));

    expect(reportData).toEqual([
      { dia: '01/06', entradas: 0, saidas: 0 },
      { dia: '02/06', entradas: 0, saidas: 0 },
    ]);
    expect(resultado.totalTransacoes).toBe(0);
    expect(resultado.totalTaxasCents).toBe(0);
    expect(resultado.volumeCents).toBe(0);
    expect(resultado.ticketMedioCents).toBe(0);
  });

  it('respects agrupamento=mes formatting (mm/yyyy)', async () => {
    const { user, conta } = await createUser({ saldo: 0 });

    await inserirTx(user.id, conta.id, {
      direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 0, liquidoCents: 10000,
      createdAt: D('2026-06-01'),
    }, [10000]);

    const resultado = await obterRelatorio(testDb, user.id, {
      de: '2026-06-01', ate: '2026-06-01', agrupamento: 'mes',
    });

    const reportData = resultado.serie.map((p) => ({
      dia: formatPeriodoLabel(p.periodo),
      entradas: round2(centsToReais(p.entradasCents)),
      saidas: round2(centsToReais(p.saidasCents)),
    }));

    expect(reportData).toEqual([{ dia: '06/2026', entradas: 100, saidas: 0 }]);
  });
});

// --- Janela [de, ate] por período (7/30/90 dias) ---
//
// `getRelatoriosFn` (a server function em si) não pode ser invocada diretamente aqui:
// sem o babel transform de build, `createServerFn(...).handler(fn)` não separa
// extractedFn/serverFn corretamente e a chamada cai no branch client, que por sua vez
// invoca `getStartContext()` — lançando "No Start context found in AsyncLocalStorage"
// fora do runtime real do TanStack Start (confirmado empiricamente rodando o probe).
// Mesma limitação já documentada em envio.functions.test.ts.
//
// Por isso testamos a fórmula de janela (mirrorada abaixo, igual ao `formatPeriodoLabel`
// já mirrorado neste arquivo) através do comportamento real de limite de datas em
// `obterRelatorio` — a função que o handler efetivamente chama para montar a resposta.
describe('getRelatoriosFn: janela [de, ate] por período (7/30/90 dias)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  /** Mirror exato da fórmula em getRelatoriosFn: dias -> deStr, dado um ateStr fixo. */
  function deStrParaPeriodo(dias: number, ateStr: string): string {
    return new Date(new Date(`${ateStr}T00:00:00.000Z`).getTime() - (dias - 1) * DIA_MS)
      .toISOString().slice(0, 10);
  }

  /** 00:00:00 do dia `dataStr` em America/Sao_Paulo, como instante UTC. */
  function inicioDoDiaSP(dataStr: string): Date {
    return new Date(new Date(`${dataStr}T00:00:00.000Z`).getTime() + SP_OFFSET_MS);
  }

  /** 23:59:59.999 do dia `dataStr` em America/Sao_Paulo, como instante UTC. */
  function fimDoDiaSP(dataStr: string): Date {
    return new Date(inicioDoDiaSP(dataStr).getTime() + DIA_MS - 1);
  }

  it.each([[7], [30], [90]])(
    'periodo=%i dias: inclui os limites exatos da janela e exclui 1ms antes/depois',
    async (dias) => {
      const { user, conta } = await createUser({ saldo: 0 });
      const ateStr = '2026-06-30';
      const deStr = deStrParaPeriodo(dias, ateStr);

      // dentro da janela, exatamente nos limites (início do dia `de` / fim do dia `ate`)
      await inserirTx(user.id, conta.id, {
        valorBaseCents: 1000, taxaCents: 0, liquidoCents: 1000,
        createdAt: inicioDoDiaSP(deStr),
      });
      await inserirTx(user.id, conta.id, {
        valorBaseCents: 2000, taxaCents: 0, liquidoCents: 2000,
        createdAt: fimDoDiaSP(ateStr),
      });

      // fora da janela por 1ms: um instante antes do início e um depois do fim
      await inserirTx(user.id, conta.id, {
        valorBaseCents: 500000, taxaCents: 0, liquidoCents: 500000,
        createdAt: new Date(inicioDoDiaSP(deStr).getTime() - 1),
      });
      await inserirTx(user.id, conta.id, {
        valorBaseCents: 600000, taxaCents: 0, liquidoCents: 600000,
        createdAt: new Date(fimDoDiaSP(ateStr).getTime() + 1),
      });

      const resultado = await obterRelatorio(testDb, user.id, {
        de: deStr, ate: ateStr, agrupamento: 'dia',
      });

      // só as duas transações dentro da janela devem contar
      expect(resultado.totalTransacoes).toBe(2);
      expect(resultado.volumeCents).toBe(3000);

      // sanity: [deStr, ateStr] cobre exatamente `dias` dias corridos (pega off-by-one)
      const diasNaJanela = Math.round(
        (new Date(`${ateStr}T00:00:00.000Z`).getTime() - new Date(`${deStr}T00:00:00.000Z`).getTime()) / DIA_MS,
      ) + 1;
      expect(diasNaJanela).toBe(dias);
    },
  );
});
