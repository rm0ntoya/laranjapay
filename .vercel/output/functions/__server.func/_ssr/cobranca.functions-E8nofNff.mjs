import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType, n as numberType } from "../_libs/zod.mjs";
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
const criarCobrancaFn_createServerFn_handler = createServerRpc({
  id: "fda6415c4cc5c43e4d27e1d0790c802f1e9d67a9fa69536533ea6aaa3ce6c5fc",
  name: "criarCobrancaFn",
  filename: "src/lib/api/cobranca.functions.ts"
}, (opts) => criarCobrancaFn.__executeServer(opts));
const criarCobrancaFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  valorReais: numberType().positive(),
  descricao: stringType().max(140).optional()
})).handler(criarCobrancaFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    bspay
  } = await import("./instance-C4HzwDgI.mjs");
  const {
    criarCobranca
  } = await import("./cobranca-ZkmU1nbz.mjs").then((n) => n.c);
  const {
    reaisToCents,
    centsToReais
  } = await import("./money-BjVQQeBy.mjs");
  const cob = await criarCobranca(getDb(), bspay, {
    userId: context.userId,
    valorCents: reaisToCents(data.valorReais),
    descricao: data.descricao,
    postbackUrl: `${process.env.APP_URL}/api/webhook/bspay`
  });
  return {
    id: cob.id,
    qrCode: cob.qrCode,
    valor: centsToReais(cob.valorBaseCents)
  };
});
const getCobrancaStatusFn_createServerFn_handler = createServerRpc({
  id: "75448c9be8f36be3d3cb024c2742fd4abe20c54725ac79ca7ef111a734c740fd",
  name: "getCobrancaStatusFn",
  filename: "src/lib/api/cobranca.functions.ts"
}, (opts) => getCobrancaStatusFn.__executeServer(opts));
const getCobrancaStatusFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(getCobrancaStatusFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getCobranca
  } = await import("./cobranca-ZkmU1nbz.mjs").then((n) => n.c);
  const cob = await getCobranca(getDb(), {
    id: data.id,
    userId: context.userId
  });
  return {
    status: cob?.status ?? "not_found"
  };
});
const simularPagamentoFn_createServerFn_handler = createServerRpc({
  id: "737411f5b20fc018e13ae40c99abca56c544a23bfdca85938718b208868f7534",
  name: "simularPagamentoFn",
  filename: "src/lib/api/cobranca.functions.ts"
}, (opts) => simularPagamentoFn.__executeServer(opts));
const simularPagamentoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(simularPagamentoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  throw new Error("indisponível em produção");
});
export {
  criarCobrancaFn_createServerFn_handler,
  getCobrancaStatusFn_createServerFn_handler,
  simularPagamentoFn_createServerFn_handler
};
