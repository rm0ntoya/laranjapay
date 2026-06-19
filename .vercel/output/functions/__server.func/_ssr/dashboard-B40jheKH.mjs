import { c as contas } from "./contas-DDIxwOxx.mjs";
import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { e as eq, a as and, f as lte, g as gte } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const SP_OFFSET_MS = 3 * 60 * 60 * 1e3;
const DIA_MS = 24 * 60 * 60 * 1e3;
function intervaloHojeUtc(agora) {
  const shifted = new Date(agora.getTime() - SP_OFFSET_MS);
  const diaStr = shifted.toISOString().slice(0, 10);
  const inicioSP = /* @__PURE__ */ new Date(`${diaStr}T00:00:00.000Z`);
  const inicioUtc = new Date(inicioSP.getTime() + SP_OFFSET_MS);
  const fimUtc = new Date(inicioUtc.getTime() + DIA_MS - 1);
  return { inicioUtc, fimUtc };
}
async function obterResumoDashboard(db, userId) {
  const { inicioUtc, fimUtc } = intervaloHojeUtc(/* @__PURE__ */ new Date());
  const [conta] = await db.select().from(contas).where(eq(contas.userId, userId));
  const txsHoje = await db.select({
    direcao: transacoes.direcao,
    valorBaseCents: transacoes.valorBaseCents,
    taxaCents: transacoes.taxaCents
  }).from(transacoes).where(and(
    eq(transacoes.userId, userId),
    eq(transacoes.estado, "completed"),
    gte(transacoes.createdAt, inicioUtc),
    lte(transacoes.createdAt, fimUtc)
  ));
  let recebidoHojeCents = 0;
  let enviadoHojeCents = 0;
  let qtdRecebidoHoje = 0;
  let qtdEnviadoHoje = 0;
  for (const t of txsHoje) {
    if (t.direcao === "cash_in") {
      recebidoHojeCents += t.valorBaseCents;
      qtdRecebidoHoje += 1;
    } else {
      enviadoHojeCents += t.valorBaseCents + t.taxaCents;
      qtdEnviadoHoje += 1;
    }
  }
  const dailyLimitCents = conta?.dailyLimitCents ?? 0;
  const limiteDiarioRestanteCents = Math.max(0, dailyLimitCents - enviadoHojeCents);
  return {
    saldoDisponivelCents: conta?.saldoDisponivelCents ?? 0,
    saldoALiberarCents: conta?.saldoALiberarCents ?? 0,
    dailyLimitCents,
    recebidoHojeCents,
    enviadoHojeCents,
    qtdRecebidoHoje,
    qtdEnviadoHoje,
    limiteDiarioRestanteCents
  };
}
export {
  obterResumoDashboard
};
