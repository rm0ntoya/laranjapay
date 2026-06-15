import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

const relatoriosInputSchema = z.object({
  agrupamento: z.enum(['dia', 'semana', 'mes']).optional(),
}).optional();

export const getRelatoriosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(relatoriosInputSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterRelatorio } = await import('@/services/relatorios');
    const { centsToReais } = await import('@/adapters/money');

    const db = getDb();
    const userId = context.userId;

    const resultado = await obterRelatorio(db, userId, {
      agrupamento: data?.agrupamento,
    });

    const reportData = resultado.serie.map((p) => ({
      dia: formatPeriodoLabel(p.periodo),
      entradas: round2(centsToReais(p.entradasCents)),
      saidas: round2(centsToReais(p.saidasCents)),
    }));

    const saldoData = resultado.serie.map((p) => ({
      dia: formatPeriodoLabel(p.periodo),
      saldo: round2(centsToReais(p.saldoCents)),
    }));

    return {
      reportData,
      saldoData,
      summary: {
        volume: round2(centsToReais(resultado.volumeCents)),
        taxas: round2(centsToReais(resultado.totalTaxasCents)),
        ticketMedio: round2(centsToReais(resultado.ticketMedioCents)),
        totalTransacoes: resultado.totalTransacoes,
      },
    };
  });

/** Converte 'yyyy-mm-dd' -> 'dd/mm' e 'yyyy-mm' -> 'mm/yyyy'. */
function formatPeriodoLabel(periodo: string): string {
  const parts = periodo.split('-');
  if (parts.length === 3) {
    const [, mm, dd] = parts;
    return `${dd}/${mm}`;
  }
  const [yyyy, mm] = parts;
  return `${mm}/${yyyy}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
