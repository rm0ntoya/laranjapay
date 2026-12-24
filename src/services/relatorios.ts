import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cardCobrancas, cobrancas, contas, ledgerEntries, transacoes } from '@/db/schema';
import { DomainError } from '@/lib/errors';

export type Agrupamento = 'dia' | 'semana' | 'mes';

export interface RelatorioFiltros {
  de?: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  ate?: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  agrupamento?: Agrupamento;
}

export interface RelatorioSeriePonto {
  periodo: string; // yyyy-mm-dd (dia/semana, início da semana=segunda) ou yyyy-mm (mes)
  entradasCents: number;
  saidasCents: number;
  saldoCents: number; // saldo acumulado ao final do período
}

export interface RelatorioResultado {
  serie: RelatorioSeriePonto[];
  totalTaxasCents: number;
  volumeCents: number;
  ticketMedioCents: number;
  totalTransacoes: number;
}

const AGRUPAMENTOS: Agrupamento[] = ['dia', 'semana', 'mes'];
const DIA_MS = 24 * 60 * 60 * 1000;
// America/Sao_Paulo é UTC-3 fixo (sem horário de verão desde 2019).
const SP_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Converte um instante UTC para a "data civil deslocada" usada para extrair dia/semana/mês em SP. */
function toSaoPauloShifted(d: Date): Date {
  return new Date(d.getTime() - SP_OFFSET_MS);
}

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** d é uma data deslocada para SP (ver toSaoPauloShifted). Retorna a chave do período. */
function periodKey(d: Date, agrupamento: Agrupamento): string {
  if (agrupamento === 'mes') return fmtDate(d).slice(0, 7);
  if (agrupamento === 'dia') return fmtDate(d);
  const dow = d.getUTCDay(); // 0=domingo..6=sábado
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return fmtDate(new Date(d.getTime() + diffToMonday * DIA_MS));
}

/** Gera as chaves de período (em ordem) cobrindo [deStr, ateStr], ambos yyyy-mm-dd civis em SP. */
function generatePeriodKeys(deStr: string, ateStr: string, agrupamento: Agrupamento): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  let cursor = new Date(`${deStr}T00:00:00.000Z`);
  const end = new Date(`${ateStr}T00:00:00.000Z`);
  while (cursor.getTime() <= end.getTime()) {
    const key = periodKey(cursor, agrupamento);
    if (!seen.has(key)) { seen.add(key); keys.push(key); }
    cursor = new Date(cursor.getTime() + DIA_MS);
  }
  return keys;
}

export async function obterRelatorio(
  db: DB, userId: string, filtros: RelatorioFiltros = {},
): Promise<RelatorioResultado> {
  const agrupamento = filtros.agrupamento ?? 'dia';
  if (!AGRUPAMENTOS.includes(agrupamento)) {
    throw new DomainError('agrupamento inválido', 'INVALID_AGRUPAMENTO');
  }

  const hojeSP = toSaoPauloShifted(new Date());
  const ateStr = filtros.ate ?? fmtDate(hojeSP);
  const ate = new Date(`${ateStr}T00:00:00.000Z`);
  if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');

  const deStr = filtros.de ?? fmtDate(new Date(ate.getTime() - 29 * DIA_MS));
  const de = new Date(`${deStr}T00:00:00.000Z`);
  if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');

  if (de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  // Limites em UTC correspondentes ao início do dia "de" e ao fim do dia "ate", em SP.
  const deUtc = new Date(de.getTime() + SP_OFFSET_MS);
  const ateUtc = new Date(ate.getTime() + SP_OFFSET_MS + DIA_MS - 1);

  const [conta] = await db.select({ id: contas.id }).from(contas).where(eq(contas.userId, userId));
  const contaId = conta?.id;

  const [txs, ledgerNoPeriodo, ledgerAntes] = await Promise.all([
    db.select().from(transacoes)
      .where(and(
        eq(transacoes.userId, userId),
        eq(transacoes.estado, 'completed'),
        gte(transacoes.createdAt, deUtc),
        lte(transacoes.createdAt, ateUtc),
      ))
      .orderBy(asc(transacoes.createdAt)),
    contaId
      ? db.select({ valorCents: ledgerEntries.valorCents, createdAt: ledgerEntries.createdAt })
        .from(ledgerEntries)
        .where(and(
          eq(ledgerEntries.contaId, contaId),
          gte(ledgerEntries.createdAt, deUtc),
          lte(ledgerEntries.createdAt, ateUtc),
        ))
        .orderBy(asc(ledgerEntries.createdAt))
      : Promise.resolve([]),
    contaId
      ? db.select({ valorCents: ledgerEntries.valorCents })
        .from(ledgerEntries)
        .where(and(
          eq(ledgerEntries.contaId, contaId),
          lte(ledgerEntries.createdAt, new Date(deUtc.getTime() - 1)),
        ))
      : Promise.resolve([]),
  ]);

  const periodKeys = generatePeriodKeys(deStr, ateStr, agrupamento);
  const buckets = new Map<string, { entradas: number; saidas: number; saldoDelta: number }>();
  for (const key of periodKeys) buckets.set(key, { entradas: 0, saidas: 0, saldoDelta: 0 });

  let totalTaxasCents = 0;
  let volumeCents = 0;

  for (const tx of txs) {
    const key = periodKey(toSaoPauloShifted(tx.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) {
      if (tx.direcao === 'cash_in') bucket.entradas += tx.valorBaseCents;
      else bucket.saidas += tx.valorBaseCents + tx.taxaCents;
    }
    totalTaxasCents += tx.taxaCents;
    volumeCents += tx.valorBaseCents;
  }

  for (const entry of ledgerNoPeriodo) {
    const key = periodKey(toSaoPauloShifted(entry.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) bucket.saldoDelta += entry.valorCents;
  }

  const baseline = ledgerAntes.reduce((sum, e) => sum + e.valorCents, 0);

  let saldoAcumulado = baseline;
  const serie: RelatorioSeriePonto[] = periodKeys.map((key) => {
    const b = buckets.get(key)!;
    saldoAcumulado += b.saldoDelta;
    return { periodo: key, entradasCents: b.entradas, saidasCents: b.saidas, saldoCents: saldoAcumulado };
  });

  const totalTransacoes = txs.length;
  const ticketMedioCents = totalTransacoes > 0 ? Math.round(volumeCents / totalTransacoes) : 0;

  return { serie, totalTaxasCents, volumeCents, ticketMedioCents, totalTransacoes };
}

// --- Analytics complementares (breakdown por carteira/origem + top contrapartes) ---
// Read-only: reaproveita a mesma janela [de, ate] do relatório principal, mas com uma
// query própria (sem os joins de ledger que obterRelatorio precisa pro saldo acumulado).

export type OrigemCashIn = 'link' | 'cobranca' | 'api' | 'outro';

export interface WalletBreakdownItem {
  provider: string; // 'onlyup' | 'ggpix' (ou outro valor futuro de transacoes.provider)
  valorCents: number;
  qtd: number;
}

export interface OrigemBreakdownItem {
  origem: OrigemCashIn;
  valorCents: number;
  qtd: number;
}

export interface ContraparteTopItem {
  contraparte: string;
  valorCents: number;
  qtd: number;
  cashInCents: number;
  cashOutCents: number;
}

export interface RelatorioAnalytics {
  walletBreakdown: WalletBreakdownItem[];
  origemBreakdown: OrigemBreakdownItem[];
  topContrapartes: ContraparteTopItem[];
}

export interface AnalyticsFiltros {
  de: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  ate: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
}

/**
 * Agrega, para o período [de, ate] (civil, America/Sao_Paulo), três recortes das
 * transações `completed` do usuário:
 * - `walletBreakdown`: volume (valor base) e quantidade por carteira/provider (onlyup/ggpix),
 *   considerando todas as direções.
 * - `origemBreakdown`: só cash-in (dinheiro entrando), classificado por origem — 'api' quando
 *   a transação ou a cobrança associada tem `apiAppId`; 'link' quando a cobrança tem
 *   `paymentLinkId`; 'cobranca' quando existe cobrança sem link; 'outro' quando não há
 *   cobrança associada (ex.: dado legado/seed).
 * - `topContrapartes`: as `topN` contrapartes com maior volume (soma de valor base, ambas
 *   direções), com o quanto disso veio de cash-in vs cash-out.
 *
 * Toda a agregação roda em memória sobre as linhas já filtradas por `userId` — mesmo estilo
 * de `obterRelatorio` (nada de leak entre usuários; duas queries extras, sem writes).
 */
export async function obterAnalyticsRelatorio(
  db: DB, userId: string, filtros: AnalyticsFiltros, topN = 8,
): Promise<RelatorioAnalytics> {
  const de = new Date(`${filtros.de}T00:00:00.000Z`);
  const ate = new Date(`${filtros.ate}T00:00:00.000Z`);
  if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');
  if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');
  if (de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  const deUtc = new Date(de.getTime() + SP_OFFSET_MS);
  const ateUtc = new Date(ate.getTime() + SP_OFFSET_MS + DIA_MS - 1);

  const txs = await db.select({
    id: transacoes.id,
    direcao: transacoes.direcao,
    valorBaseCents: transacoes.valorBaseCents,
    provider: transacoes.provider,
    contraparte: transacoes.contraparte,
    apiAppId: transacoes.apiAppId,
  }).from(transacoes).where(and(
    eq(transacoes.userId, userId),
    eq(transacoes.estado, 'completed'),
    gte(transacoes.createdAt, deUtc),
    lte(transacoes.createdAt, ateUtc),
  ));

  // breakdown por carteira — todas as direções
  const walletMap = new Map<string, { valorCents: number; qtd: number }>();
  for (const t of txs) {
    const acc = walletMap.get(t.provider) ?? { valorCents: 0, qtd: 0 };
    acc.valorCents += t.valorBaseCents;
    acc.qtd += 1;
    walletMap.set(t.provider, acc);
  }
  const walletBreakdown = Array.from(walletMap.entries())
    .map(([provider, v]) => ({ provider, ...v }))
    .sort((a, b) => b.valorCents - a.valorCents);

  // breakdown por origem — só cash-in; precisa da cobrança associada (se houver) pra classificar
  const cashInTxs = txs.filter((t) => t.direcao === 'cash_in');
  const cashInIds = cashInTxs.map((t) => t.id);
  const cobrancaPorTx = new Map<string, { apiAppId: string | null; paymentLinkId: string | null }>();
  if (cashInIds.length > 0) {
    const cobs = await db.select({
      transacaoId: cobrancas.transacaoId,
      apiAppId: cobrancas.apiAppId,
      paymentLinkId: cobrancas.paymentLinkId,
    }).from(cobrancas).where(and(
      eq(cobrancas.userId, userId),
      inArray(cobrancas.transacaoId, cashInIds),
    ));
    for (const c of cobs) {
      if (c.transacaoId) cobrancaPorTx.set(c.transacaoId, { apiAppId: c.apiAppId, paymentLinkId: c.paymentLinkId });
    }
  }

  const origemMap = new Map<OrigemCashIn, { valorCents: number; qtd: number }>();
  for (const t of cashInTxs) {
    const cob = cobrancaPorTx.get(t.id);
    let origem: OrigemCashIn;
    if (t.apiAppId || cob?.apiAppId) origem = 'api';
    else if (cob?.paymentLinkId) origem = 'link';
    else if (cob) origem = 'cobranca';
    else origem = 'outro';
    const acc = origemMap.get(origem) ?? { valorCents: 0, qtd: 0 };
    acc.valorCents += t.valorBaseCents;
    acc.qtd += 1;
    origemMap.set(origem, acc);
  }
  const origemBreakdown = Array.from(origemMap.entries())
    .map(([origem, v]) => ({ origem, ...v }))
    .sort((a, b) => b.valorCents - a.valorCents);

  // top contrapartes — por volume, ambas direções, ignora contraparte vazia/nula
  const contraparteMap = new Map<string, { valorCents: number; qtd: number; cashInCents: number; cashOutCents: number }>();
  for (const t of txs) {
    const nome = t.contraparte?.trim();
    if (!nome) continue;
    const acc = contraparteMap.get(nome) ?? { valorCents: 0, qtd: 0, cashInCents: 0, cashOutCents: 0 };
    acc.valorCents += t.valorBaseCents;
    acc.qtd += 1;
    if (t.direcao === 'cash_in') acc.cashInCents += t.valorBaseCents;
    else acc.cashOutCents += t.valorBaseCents;
    contraparteMap.set(nome, acc);
  }
  const topContrapartes = Array.from(contraparteMap.entries())
    .map(([contraparte, v]) => ({ contraparte, ...v }))
    .sort((a, b) => b.valorCents - a.valorCents)
    .slice(0, topN);

  return { walletBreakdown, origemBreakdown, topContrapartes };
}

// --- Analytics de CARTÃO ---------------------------------------------------------------
// Vendas no cartão NÃO vivem em `transacoes` (ver CLAUDE.md): moram em `card_cobrancas` e só
// viram linha de extrato quando o cron card-balance-release libera o saldo, o que sem
// antecipação leva D+32. Consequência: até esta seção existir, o relatório do usuário ignorava
// completamente o cartão — uma venda aprovada hoje não aparecia em lugar nenhum, e as
// RECUSADAS nunca apareceriam (elas nunca viram transação).

export type CardStatusRelatorio = 'aprovadas' | 'liquidadas' | 'liberadas' | 'recusadas' | 'estornadas' | 'processando';

export interface CardStatusItem {
  status: CardStatusRelatorio;
  qtd: number;
  valorCents: number;
  liquidoCents: number;
  /** Percentual sobre o total de TENTATIVAS do período (0–100, 1 casa). */
  pctQtd: number;
}

export interface CardParcelamentoItem {
  installmentCount: number;
  qtd: number;
  valorCents: number;
}

export interface RelatorioCartao {
  /** Tentativas de pagamento no período — inclui recusadas. Base dos percentuais. */
  totalTentativas: number;
  /** Aprovadas = tudo que o comprador pagou com sucesso (confirmed/received/released). */
  qtdAprovadas: number;
  qtdRecusadas: number;
  qtdEstornadas: number;
  /** Aprovadas ÷ tentativas × 100. A métrica que responde "quanto do meu cartão passa?". */
  taxaAprovacaoPct: number;
  taxaRecusaPct: number;
  /** Bruto e líquido apenas das aprovadas. */
  volumeAprovadoCents: number;
  liquidoAprovadoCents: number;
  taxasCents: number;
  ticketMedioCents: number;
  /** Líquido aprovado que ainda não caiu no saldo (aguardando liquidação + hold). */
  aLiberarCents: number;
  porStatus: CardStatusItem[];
  porParcelamento: CardParcelamentoItem[];
  /** Motivos de recusa mais comuns — o que dá para acionar para vender mais. */
  topMotivosRecusa: { motivo: string; qtd: number }[];
}

/** Mapeia o status cru de `card_cobrancas` para o vocabulário do relatório. `received` é
 *  "liquidou na adquirente mas ainda em hold"; `released_at` preenchido é "já caiu no saldo". */
function statusRelatorio(status: string, releasedAt: Date | null): CardStatusRelatorio {
  if (status === 'refused') return 'recusadas';
  if (status === 'chargeback' || status === 'refunded') return 'estornadas';
  if (status === 'pending') return 'processando';
  if (releasedAt) return 'liberadas';
  if (status === 'received') return 'liquidadas';
  return 'aprovadas';
}

const APROVADAS: CardStatusRelatorio[] = ['aprovadas', 'liquidadas', 'liberadas'];

function pct(parte: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((parte / total) * 1000) / 10;
}

export async function obterRelatorioCartao(
  db: DB, userId: string, filtros: AnalyticsFiltros,
): Promise<RelatorioCartao> {
  const de = new Date(`${filtros.de}T00:00:00.000Z`);
  const ate = new Date(`${filtros.ate}T00:00:00.000Z`);
  if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');
  if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');
  if (de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  const deUtc = new Date(de.getTime() + SP_OFFSET_MS);
  const ateUtc = new Date(ate.getTime() + SP_OFFSET_MS + DIA_MS - 1);

  const vendas = await db.select({
    status: cardCobrancas.status,
    valorCents: cardCobrancas.valorCents,
    taxaCents: cardCobrancas.taxaCents,
    liquidoCents: cardCobrancas.liquidoCents,
    installmentCount: cardCobrancas.installmentCount,
    refusedReason: cardCobrancas.refusedReason,
    releasedAt: cardCobrancas.releasedAt,
  }).from(cardCobrancas).where(and(
    eq(cardCobrancas.userId, userId),
    gte(cardCobrancas.createdAt, deUtc),
    lte(cardCobrancas.createdAt, ateUtc),
  ));

  const statusMap = new Map<CardStatusRelatorio, { qtd: number; valorCents: number; liquidoCents: number }>();
  const parcelaMap = new Map<number, { qtd: number; valorCents: number }>();
  const motivoMap = new Map<string, number>();

  let qtdAprovadas = 0, qtdRecusadas = 0, qtdEstornadas = 0;
  let volumeAprovadoCents = 0, liquidoAprovadoCents = 0, taxasCents = 0, aLiberarCents = 0;

  for (const v of vendas) {
    const st = statusRelatorio(v.status, v.releasedAt);
    const acc = statusMap.get(st) ?? { qtd: 0, valorCents: 0, liquidoCents: 0 };
    acc.qtd += 1;
    acc.valorCents += v.valorCents;
    acc.liquidoCents += v.liquidoCents;
    statusMap.set(st, acc);

    if (APROVADAS.includes(st)) {
      qtdAprovadas += 1;
      volumeAprovadoCents += v.valorCents;
      liquidoAprovadoCents += v.liquidoCents;
      taxasCents += v.taxaCents;
      // "A liberar" = aprovado mas ainda não creditado. `liberadas` já está no saldo.
      if (st !== 'liberadas') aLiberarCents += v.liquidoCents;

      const p = parcelaMap.get(v.installmentCount) ?? { qtd: 0, valorCents: 0 };
      p.qtd += 1;
      p.valorCents += v.valorCents;
      parcelaMap.set(v.installmentCount, p);
    } else if (st === 'recusadas') {
      qtdRecusadas += 1;
      const motivo = v.refusedReason?.trim() || 'Não informado pela adquirente';
      motivoMap.set(motivo, (motivoMap.get(motivo) ?? 0) + 1);
    } else if (st === 'estornadas') {
      qtdEstornadas += 1;
    }
  }

  const totalTentativas = vendas.length;

  return {
    totalTentativas,
    qtdAprovadas,
    qtdRecusadas,
    qtdEstornadas,
    taxaAprovacaoPct: pct(qtdAprovadas, totalTentativas),
    taxaRecusaPct: pct(qtdRecusadas, totalTentativas),
    volumeAprovadoCents,
    liquidoAprovadoCents,
    taxasCents,
    ticketMedioCents: qtdAprovadas > 0 ? Math.round(volumeAprovadoCents / qtdAprovadas) : 0,
    aLiberarCents,
    porStatus: Array.from(statusMap.entries())
      .map(([status, v]) => ({ status, ...v, pctQtd: pct(v.qtd, totalTentativas) }))
      .sort((a, b) => b.qtd - a.qtd),
    porParcelamento: Array.from(parcelaMap.entries())
      .map(([installmentCount, v]) => ({ installmentCount, ...v }))
      .sort((a, b) => a.installmentCount - b.installmentCount),
    topMotivosRecusa: Array.from(motivoMap.entries())
      .map(([motivo, qtd]) => ({ motivo, qtd }))
      .sort((a, b) => b.qtd - a.qtd)
      .slice(0, 5),
  };
}
