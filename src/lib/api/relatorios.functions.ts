import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const PERIODOS = ['7', '30', '90'] as const;
export type PeriodoRelatorio = (typeof PERIODOS)[number];

const relatoriosInputSchema = z.object({
  dias: z.enum(PERIODOS).optional(),
}).optional();

const SP_OFFSET_MS = 3 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

export const getRelatoriosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(relatoriosInputSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterRelatorio, obterAnalyticsRelatorio, obterRelatorioCartao } = await import('@/services/relatorios');
    const { centsToReais } = await import('@/adapters/money');

    const db = getDb();
    const userId = context.userId;

    const periodo: PeriodoRelatorio = data?.dias ?? '30';
    const dias = Number(periodo);

    // Janela [de, ate] civil em America/Sao_Paulo terminando hoje — mesma lógica de default
    // que `obterRelatorio` usa internamente (30 dias fixos), só que parametrizada pelo
    // período escolhido no SegmentedControl (7/30/90 dias).
    const hojeSP = new Date(Date.now() - SP_OFFSET_MS);
    const ateStr = hojeSP.toISOString().slice(0, 10);
    const deStr = new Date(new Date(`${ateStr}T00:00:00.000Z`).getTime() - (dias - 1) * DIA_MS)
      .toISOString().slice(0, 10);

    const [resultado, analytics, cartao] = await Promise.all([
      obterRelatorio(db, userId, { de: deStr, ate: ateStr, agrupamento: 'dia' }),
      obterAnalyticsRelatorio(db, userId, { de: deStr, ate: ateStr }),
      // Cartão vem de `card_cobrancas`, não de `transacoes` — sem esta chamada o relatório
      // ignora as vendas no cartão até o cron liberar o saldo (D+32), e as recusadas nunca
      // apareceriam.
      obterRelatorioCartao(db, userId, { de: deStr, ate: ateStr }),
    ]);

    // Série pronta pro TrendChart (ui-pro): "date" em ISO (yyyy-mm-dd), "value" em reais.
    const receitaTrend = resultado.serie.map((p) => ({
      date: p.periodo,
      value: round2(centsToReais(p.entradasCents)),
    }));

    return {
      periodo,
      receitaTrend,
      summary: {
        volume: round2(centsToReais(resultado.volumeCents)),
        taxas: round2(centsToReais(resultado.totalTaxasCents)),
        ticketMedio: round2(centsToReais(resultado.ticketMedioCents)),
        totalTransacoes: resultado.totalTransacoes,
      },
      walletBreakdown: analytics.walletBreakdown.map((w) => ({
        provider: w.provider,
        valor: round2(centsToReais(w.valorCents)),
        qtd: w.qtd,
      })),
      origemBreakdown: analytics.origemBreakdown.map((o) => ({
        origem: o.origem,
        valor: round2(centsToReais(o.valorCents)),
        qtd: o.qtd,
      })),
      topContrapartes: analytics.topContrapartes.map((c) => ({
        contraparte: c.contraparte,
        valor: round2(centsToReais(c.valorCents)),
        qtd: c.qtd,
        cashIn: round2(centsToReais(c.cashInCents)),
        cashOut: round2(centsToReais(c.cashOutCents)),
      })),
      cartao: {
        totalTentativas: cartao.totalTentativas,
        qtdAprovadas: cartao.qtdAprovadas,
        qtdRecusadas: cartao.qtdRecusadas,
        qtdEstornadas: cartao.qtdEstornadas,
        taxaAprovacaoPct: cartao.taxaAprovacaoPct,
        taxaRecusaPct: cartao.taxaRecusaPct,
        volumeAprovado: round2(centsToReais(cartao.volumeAprovadoCents)),
        liquidoAprovado: round2(centsToReais(cartao.liquidoAprovadoCents)),
        taxas: round2(centsToReais(cartao.taxasCents)),
        ticketMedio: round2(centsToReais(cartao.ticketMedioCents)),
        aLiberar: round2(centsToReais(cartao.aLiberarCents)),
        porStatus: cartao.porStatus.map((s) => ({
          status: s.status,
          qtd: s.qtd,
          valor: round2(centsToReais(s.valorCents)),
          pctQtd: s.pctQtd,
        })),
        porParcelamento: cartao.porParcelamento.map((p) => ({
          installmentCount: p.installmentCount,
          qtd: p.qtd,
          valor: round2(centsToReais(p.valorCents)),
        })),
        topMotivosRecusa: cartao.topMotivosRecusa,
      },
    };
  });

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
