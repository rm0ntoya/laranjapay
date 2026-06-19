import { c as contas } from "./contas-DDIxwOxx.mjs";
import { t as transacoes, l as ledgerEntries } from "./transacoes-4n2rYAxz.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq, a as and, f as lte, g as gte, A as asc } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const AGRUPAMENTOS = ["dia", "semana", "mes"];
const DIA_MS = 24 * 60 * 60 * 1e3;
const SP_OFFSET_MS = 3 * 60 * 60 * 1e3;
function toSaoPauloShifted(d) {
  return new Date(d.getTime() - SP_OFFSET_MS);
}
function fmtDate(d) {
  return d.toISOString().slice(0, 10);
}
function periodKey(d, agrupamento) {
  if (agrupamento === "mes") return fmtDate(d).slice(0, 7);
  if (agrupamento === "dia") return fmtDate(d);
  const dow = d.getUTCDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return fmtDate(new Date(d.getTime() + diffToMonday * DIA_MS));
}
function generatePeriodKeys(deStr, ateStr, agrupamento) {
  const keys = [];
  const seen = /* @__PURE__ */ new Set();
  let cursor = /* @__PURE__ */ new Date(`${deStr}T00:00:00.000Z`);
  const end = /* @__PURE__ */ new Date(`${ateStr}T00:00:00.000Z`);
  while (cursor.getTime() <= end.getTime()) {
    const key = periodKey(cursor, agrupamento);
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
    cursor = new Date(cursor.getTime() + DIA_MS);
  }
  return keys;
}
async function obterRelatorio(db, userId, filtros = {}) {
  const agrupamento = filtros.agrupamento ?? "dia";
  if (!AGRUPAMENTOS.includes(agrupamento)) {
    throw new DomainError("agrupamento inválido", "INVALID_AGRUPAMENTO");
  }
  const hojeSP = toSaoPauloShifted(/* @__PURE__ */ new Date());
  const ateStr = filtros.ate ?? fmtDate(hojeSP);
  const ate = /* @__PURE__ */ new Date(`${ateStr}T00:00:00.000Z`);
  if (isNaN(ate.getTime())) throw new DomainError("data final inválida", "INVALID_PERIOD");
  const deStr = filtros.de ?? fmtDate(new Date(ate.getTime() - 29 * DIA_MS));
  const de = /* @__PURE__ */ new Date(`${deStr}T00:00:00.000Z`);
  if (isNaN(de.getTime())) throw new DomainError("data inicial inválida", "INVALID_PERIOD");
  if (de > ate) throw new DomainError("período inválido: data final antes da inicial", "INVALID_PERIOD");
  const deUtc = new Date(de.getTime() + SP_OFFSET_MS);
  const ateUtc = new Date(ate.getTime() + SP_OFFSET_MS + DIA_MS - 1);
  const [conta] = await db.select({ id: contas.id }).from(contas).where(eq(contas.userId, userId));
  const contaId = conta?.id;
  const [txs, ledgerNoPeriodo, ledgerAntes] = await Promise.all([
    db.select().from(transacoes).where(and(
      eq(transacoes.userId, userId),
      eq(transacoes.estado, "completed"),
      gte(transacoes.createdAt, deUtc),
      lte(transacoes.createdAt, ateUtc)
    )).orderBy(asc(transacoes.createdAt)),
    contaId ? db.select({ valorCents: ledgerEntries.valorCents, createdAt: ledgerEntries.createdAt }).from(ledgerEntries).where(and(
      eq(ledgerEntries.contaId, contaId),
      gte(ledgerEntries.createdAt, deUtc),
      lte(ledgerEntries.createdAt, ateUtc)
    )).orderBy(asc(ledgerEntries.createdAt)) : Promise.resolve([]),
    contaId ? db.select({ valorCents: ledgerEntries.valorCents }).from(ledgerEntries).where(and(
      eq(ledgerEntries.contaId, contaId),
      lte(ledgerEntries.createdAt, new Date(deUtc.getTime() - 1))
    )) : Promise.resolve([])
  ]);
  const periodKeys = generatePeriodKeys(deStr, ateStr, agrupamento);
  const buckets = /* @__PURE__ */ new Map();
  for (const key of periodKeys) buckets.set(key, { entradas: 0, saidas: 0, saldoDelta: 0 });
  let totalTaxasCents = 0;
  let volumeCents = 0;
  for (const tx of txs) {
    const key = periodKey(toSaoPauloShifted(tx.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) {
      if (tx.direcao === "cash_in") bucket.entradas += tx.valorBaseCents;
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
  const serie = periodKeys.map((key) => {
    const b = buckets.get(key);
    saldoAcumulado += b.saldoDelta;
    return { periodo: key, entradasCents: b.entradas, saidasCents: b.saidas, saldoCents: saldoAcumulado };
  });
  const totalTransacoes = txs.length;
  const ticketMedioCents = totalTransacoes > 0 ? Math.round(volumeCents / totalTransacoes) : 0;
  return { serie, totalTaxasCents, volumeCents, ticketMedioCents, totalTransacoes };
}
export {
  obterRelatorio
};
