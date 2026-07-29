import { and, eq, gte, lt, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, contas, users } from '@/db/schema';

export type Periodo = 'hoje' | '7d' | '30d' | 'total';

export interface Janela { inicio: Date | null; fim: Date; }
export interface Janelas { atual: Janela; anterior: Janela | null; }

const DIA_MS = 86_400_000;

export function resolveJanelas(periodo: Periodo, agora = new Date()): Janelas {
  const fim = agora;
  if (periodo === 'total') return { atual: { inicio: null, fim }, anterior: null };
  const dias = periodo === 'hoje' ? 1 : periodo === '7d' ? 7 : 30;
  const inicio = new Date(fim.getTime() - dias * DIA_MS);
  const anteriorFim = inicio;
  const anteriorInicio = new Date(inicio.getTime() - dias * DIA_MS);
  return { atual: { inicio, fim }, anterior: { inicio: anteriorInicio, fim: anteriorFim } };
}

function janelaWhere(j: Janela) {
  const conds = [eq(transacoes.estado, 'completed'), lt(transacoes.createdAt, j.fim)];
  if (j.inicio) conds.push(gte(transacoes.createdAt, j.inicio));
  return and(...conds);
}

async function somaDirecao(db: DB, j: Janela, direcao: 'cash_in' | 'cash_out'): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${transacoes.valorBaseCents}), 0)` })
    .from(transacoes).where(and(janelaWhere(j), eq(transacoes.direcao, direcao)));
  return Number(r?.s ?? 0);
}

async function somaTaxas(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${transacoes.taxaCents}), 0)` })
    .from(transacoes).where(janelaWhere(j));
  return Number(r?.s ?? 0);
}

async function somaCusto(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${transacoes.custoGatewayCents}), 0)` })
    .from(transacoes).where(janelaWhere(j));
  return Number(r?.s ?? 0);
}

async function ticketMedio(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ a: sql<number>`coalesce(avg(${transacoes.valorBaseCents}), 0)` })
    .from(transacoes).where(janelaWhere(j));
  return Math.round(Number(r?.a ?? 0));
}

async function mediaDeposito(db: DB, j: Janela): Promise<number> {
  const [r] = await db.select({ a: sql<number>`coalesce(avg(${transacoes.valorBaseCents}), 0)` })
    .from(transacoes).where(and(janelaWhere(j), eq(transacoes.direcao, 'cash_in')));
  return Math.round(Number(r?.a ?? 0));
}

async function saldoTotalPlataforma(db: DB): Promise<number> {
  const [r] = await db.select({
    s: sql<number>`coalesce(sum(${contas.saldoDisponivelCents} + ${contas.saldoALiberarCents}), 0)`,
  }).from(contas);
  return Number(r?.s ?? 0);
}

async function retencaoMediaDias(db: DB, j: Janela): Promise<number> {
  const fimIso = j.fim.toISOString();
  const query = j.inicio
    ? sql`
      select coalesce(avg(extract(epoch from (co.created_at - ci.created_at)) / 86400), 0) as dias
      from transacoes co
      cross join lateral (
        select ci.created_at from transacoes ci
        where ci.user_id = co.user_id and ci.direcao = 'cash_in'
          and ci.estado = 'completed' and ci.created_at < co.created_at
        order by ci.created_at desc limit 1
      ) ci
      where co.direcao = 'cash_out' and co.estado = 'completed'
        and co.created_at < ${fimIso}::timestamptz and co.created_at >= ${j.inicio.toISOString()}::timestamptz
    `
    : sql`
      select coalesce(avg(extract(epoch from (co.created_at - ci.created_at)) / 86400), 0) as dias
      from transacoes co
      cross join lateral (
        select ci.created_at from transacoes ci
        where ci.user_id = co.user_id and ci.direcao = 'cash_in'
          and ci.estado = 'completed' and ci.created_at < co.created_at
        order by ci.created_at desc limit 1
      ) ci
      where co.direcao = 'cash_out' and co.estado = 'completed'
        and co.created_at < ${fimIso}::timestamptz
    `;
  const rows = await db.execute(query) as unknown as Array<{ dias: number }>;
  return Number(rows?.[0]?.dias ?? 0);
}

async function contadoresUsuarios(db: DB): Promise<{ total: number; ativos: number; kycPendente: number }> {
  const [r] = await db.select({
    total: sql<number>`count(*)`,
    ativos: sql<number>`count(*) filter (where ${users.status} = 'active')`,
    kycPendente: sql<number>`count(*) filter (where ${users.kycStatus} in ('pending','in_review'))`,
  }).from(users);
  return { total: Number(r?.total ?? 0), ativos: Number(r?.ativos ?? 0), kycPendente: Number(r?.kycPendente ?? 0) };
}

export interface AdminMetrics {
  periodo: Periodo;
  entradasCents: number;
  saquesCents: number;
  receitaTaxasCents: number;
  custoGatewayCents: number;
  margemRealCents: number;
  ticketMedioCents: number;
  mediaDepositoCents: number;
  saldoTotalPlataformaCents: number;
  retencaoMediaDias: number;
  usuarios: { total: number; ativos: number; kycPendente: number };
  variacao: { entradasPct: number | null; saquesPct: number | null; receitaTaxasPct: number | null };
}

function pct(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 1000) / 10;
}

export async function obterMetricasAdmin(db: DB, periodo: Periodo): Promise<AdminMetrics> {
  const { atual, anterior } = resolveJanelas(periodo);
  const [entradas, saques, taxas, custo, ticket, media, saldoTotal, retencao, usuarios] = await Promise.all([
    somaDirecao(db, atual, 'cash_in'),
    somaDirecao(db, atual, 'cash_out'),
    somaTaxas(db, atual),
    somaCusto(db, atual),
    ticketMedio(db, atual),
    mediaDeposito(db, atual),
    saldoTotalPlataforma(db),
    retencaoMediaDias(db, atual),
    contadoresUsuarios(db),
  ]);

  let variacao = { entradasPct: null as number | null, saquesPct: null as number | null, receitaTaxasPct: null as number | null };
  if (anterior) {
    const [eAnt, sAnt, tAnt] = await Promise.all([
      somaDirecao(db, anterior, 'cash_in'),
      somaDirecao(db, anterior, 'cash_out'),
      somaTaxas(db, anterior),
    ]);
    variacao = { entradasPct: pct(entradas, eAnt), saquesPct: pct(saques, sAnt), receitaTaxasPct: pct(taxas, tAnt) };
  }

  return {
    periodo, entradasCents: entradas, saquesCents: saques, receitaTaxasCents: taxas,
    custoGatewayCents: custo, margemRealCents: taxas - custo,
    ticketMedioCents: ticket, mediaDepositoCents: media, saldoTotalPlataformaCents: saldoTotal,
    retencaoMediaDias: retencao, usuarios, variacao,
  };
}

export interface SerieTemporalPonto {
  data: string; // ISO yyyy-mm-dd
  entradasCents: number;
  saidasCents: number;
  taxasCents: number;
}

/** Série diária de entradas/saídas/taxas dentro da janela do período — alimenta o TrendChart da Visão geral. */
export async function obterSerieTemporalAdmin(db: DB, periodo: Periodo): Promise<SerieTemporalPonto[]> {
  const { atual } = resolveJanelas(periodo);
  if (!atual.inicio) return [];
  const inicioIso = atual.inicio.toISOString();
  const fimIso = atual.fim.toISOString();

  const rows = await db.execute(sql`
    select
      to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as dia,
      coalesce(sum(case when direcao = 'cash_in' then valor_base_cents else 0 end), 0)::bigint as entradas,
      coalesce(sum(case when direcao = 'cash_out' then valor_base_cents else 0 end), 0)::bigint as saidas,
      coalesce(sum(taxa_cents), 0)::bigint as taxas
    from transacoes
    where estado = 'completed' and created_at >= ${inicioIso}::timestamptz and created_at < ${fimIso}::timestamptz
    group by 1
    order by 1
  `);

  return (rows as unknown as { dia: string; entradas: string; saidas: string; taxas: string }[]).map((r) => ({
    data: r.dia,
    entradasCents: Number(r.entradas),
    saidasCents: Number(r.saidas),
    taxasCents: Number(r.taxas),
  }));
}

export interface ReceitaPorCarteira {
  wallet: string;
  receitaCents: number;
  volumeCents: number;
}

/** Receita de taxas e volume transacionado agrupados por carteira (provider) — alimenta o gráfico de barras por carteira. */
export async function obterReceitaPorCarteira(db: DB, periodo: Periodo): Promise<ReceitaPorCarteira[]> {
  const { atual } = resolveJanelas(periodo);
  const fimIso = atual.fim.toISOString();
  const condicaoData = atual.inicio
    ? sql`and created_at >= ${atual.inicio.toISOString()}::timestamptz and created_at < ${fimIso}::timestamptz`
    : sql`and created_at < ${fimIso}::timestamptz`;

  const rows = await db.execute(sql`
    select provider as wallet,
      coalesce(sum(taxa_cents), 0)::bigint as receita,
      coalesce(sum(valor_base_cents), 0)::bigint as volume
    from transacoes
    where estado = 'completed' ${condicaoData}
    group by provider
    order by receita desc
  `);

  return (rows as unknown as { wallet: string; receita: string; volume: string }[]).map((r) => ({
    wallet: r.wallet,
    receitaCents: Number(r.receita),
    volumeCents: Number(r.volume),
  }));
}
