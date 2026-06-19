import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { c as contas } from "./contas-DDIxwOxx.mjs";
import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { s as sql, a as and, e as eq, l as lt, g as gte } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const DIA_MS = 864e5;
function resolveJanelas(periodo, agora = /* @__PURE__ */ new Date()) {
  const fim = agora;
  if (periodo === "total") return { atual: { inicio: null, fim }, anterior: null };
  const dias = periodo === "hoje" ? 1 : periodo === "7d" ? 7 : 30;
  const inicio = new Date(fim.getTime() - dias * DIA_MS);
  const anteriorFim = inicio;
  const anteriorInicio = new Date(inicio.getTime() - dias * DIA_MS);
  return { atual: { inicio, fim }, anterior: { inicio: anteriorInicio, fim: anteriorFim } };
}
function janelaWhere(j) {
  const conds = [eq(transacoes.estado, "completed"), lt(transacoes.createdAt, j.fim)];
  if (j.inicio) conds.push(gte(transacoes.createdAt, j.inicio));
  return and(...conds);
}
async function somaDirecao(db, j, direcao) {
  const [r] = await db.select({ s: sql`coalesce(sum(${transacoes.valorBaseCents}), 0)` }).from(transacoes).where(and(janelaWhere(j), eq(transacoes.direcao, direcao)));
  return Number(r?.s ?? 0);
}
async function somaTaxas(db, j) {
  const [r] = await db.select({ s: sql`coalesce(sum(${transacoes.taxaCents}), 0)` }).from(transacoes).where(janelaWhere(j));
  return Number(r?.s ?? 0);
}
async function ticketMedio(db, j) {
  const [r] = await db.select({ a: sql`coalesce(avg(${transacoes.valorBaseCents}), 0)` }).from(transacoes).where(janelaWhere(j));
  return Math.round(Number(r?.a ?? 0));
}
async function mediaDeposito(db, j) {
  const [r] = await db.select({ a: sql`coalesce(avg(${transacoes.valorBaseCents}), 0)` }).from(transacoes).where(and(janelaWhere(j), eq(transacoes.direcao, "cash_in")));
  return Math.round(Number(r?.a ?? 0));
}
async function saldoTotalPlataforma(db) {
  const [r] = await db.select({
    s: sql`coalesce(sum(${contas.saldoDisponivelCents} + ${contas.saldoALiberarCents}), 0)`
  }).from(contas);
  return Number(r?.s ?? 0);
}
async function retencaoMediaDias(db, j) {
  const fimIso = j.fim.toISOString();
  const query = j.inicio ? sql`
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
    ` : sql`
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
  const rows = await db.execute(query);
  return Number(rows?.[0]?.dias ?? 0);
}
async function contadoresUsuarios(db) {
  const [r] = await db.select({
    total: sql`count(*)`,
    ativos: sql`count(*) filter (where ${users.status} = 'active')`,
    kycPendente: sql`count(*) filter (where ${users.kycStatus} in ('pending','in_review'))`
  }).from(users);
  return { total: Number(r?.total ?? 0), ativos: Number(r?.ativos ?? 0), kycPendente: Number(r?.kycPendente ?? 0) };
}
function pct(atual, anterior) {
  if (anterior === 0) return null;
  return Math.round((atual - anterior) / anterior * 1e3) / 10;
}
async function obterMetricasAdmin(db, periodo) {
  const { atual, anterior } = resolveJanelas(periodo);
  const [entradas, saques, taxas, ticket, media, saldoTotal, retencao, usuarios] = await Promise.all([
    somaDirecao(db, atual, "cash_in"),
    somaDirecao(db, atual, "cash_out"),
    somaTaxas(db, atual),
    ticketMedio(db, atual),
    mediaDeposito(db, atual),
    saldoTotalPlataforma(db),
    retencaoMediaDias(db, atual),
    contadoresUsuarios(db)
  ]);
  let variacao = { entradasPct: null, saquesPct: null, receitaTaxasPct: null };
  if (anterior) {
    const [eAnt, sAnt, tAnt] = await Promise.all([
      somaDirecao(db, anterior, "cash_in"),
      somaDirecao(db, anterior, "cash_out"),
      somaTaxas(db, anterior)
    ]);
    variacao = { entradasPct: pct(entradas, eAnt), saquesPct: pct(saques, sAnt), receitaTaxasPct: pct(taxas, tAnt) };
  }
  return {
    periodo,
    entradasCents: entradas,
    saquesCents: saques,
    receitaTaxasCents: taxas,
    ticketMedioCents: ticket,
    mediaDepositoCents: media,
    saldoTotalPlataformaCents: saldoTotal,
    retencaoMediaDias: retencao,
    usuarios,
    variacao
  };
}
export {
  obterMetricasAdmin,
  resolveJanelas
};
