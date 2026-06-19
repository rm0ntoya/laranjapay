import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, e as enumType } from "../_libs/zod.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "node:stream";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "../_libs/tanstack__react-router.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const relatoriosInputSchema = objectType({
  agrupamento: enumType(["dia", "semana", "mes"]).optional()
}).optional();
const getRelatoriosFn_createServerFn_handler = createServerRpc({
  id: "edf211d8fda8882fe051901b8fd39b81c3649d572984bcce31ada7b754cd336c",
  name: "getRelatoriosFn",
  filename: "src/lib/api/relatorios.functions.ts"
}, (opts) => getRelatoriosFn.__executeServer(opts));
const getRelatoriosFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(relatoriosInputSchema).handler(getRelatoriosFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    obterRelatorio
  } = await import("./relatorios-DmXnrkux.mjs");
  const {
    centsToReais
  } = await import("./money-BjVQQeBy.mjs");
  const db = getDb();
  const userId = context.userId;
  const resultado = await obterRelatorio(db, userId, {
    agrupamento: data?.agrupamento
  });
  const reportData = resultado.serie.map((p) => ({
    dia: formatPeriodoLabel(p.periodo),
    entradas: round2(centsToReais(p.entradasCents)),
    saidas: round2(centsToReais(p.saidasCents))
  }));
  const saldoData = resultado.serie.map((p) => ({
    dia: formatPeriodoLabel(p.periodo),
    saldo: round2(centsToReais(p.saldoCents))
  }));
  return {
    reportData,
    saldoData,
    summary: {
      volume: round2(centsToReais(resultado.volumeCents)),
      taxas: round2(centsToReais(resultado.totalTaxasCents)),
      ticketMedio: round2(centsToReais(resultado.ticketMedioCents)),
      totalTransacoes: resultado.totalTransacoes
    }
  };
});
function formatPeriodoLabel(periodo) {
  const parts = periodo.split("-");
  if (parts.length === 3) {
    const [, mm2, dd] = parts;
    return `${dd}/${mm2}`;
  }
  const [yyyy, mm] = parts;
  return `${mm}/${yyyy}`;
}
function round2(n) {
  return Math.round(n * 100) / 100;
}
export {
  getRelatoriosFn_createServerFn_handler
};
