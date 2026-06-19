import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType } from "../_libs/zod.mjs";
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
const listarTransacoesFn_createServerFn_handler = createServerRpc({
  id: "ae1c136eb8bad21b4d85248009dad4dd22376eb7eb56f96ce368ad4bc1a2d0de",
  name: "listarTransacoesFn",
  filename: "src/lib/api/extrato.functions.ts"
}, (opts) => listarTransacoesFn.__executeServer(opts));
const listarTransacoesFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  busca: stringType().optional()
}).optional()).handler(listarTransacoesFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarTransacoes
  } = await import("./extrato-D841gzg6.mjs");
  const {
    toTxView
  } = await import("./transacao-DRqxYX-S.mjs");
  const r = await listarTransacoes(getDb(), context.userId, {
    busca: data?.busca
  });
  return r.items.map(toTxView);
});
const obterTransacaoFn_createServerFn_handler = createServerRpc({
  id: "e4029aca60514a5b50f1bdb7d9d1df3171ade4282a4ffc73038d28a8b485722d",
  name: "obterTransacaoFn",
  filename: "src/lib/api/extrato.functions.ts"
}, (opts) => obterTransacaoFn.__executeServer(opts));
const obterTransacaoFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(obterTransacaoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    obterTransacao
  } = await import("./extrato-D841gzg6.mjs");
  const {
    toTxView
  } = await import("./transacao-DRqxYX-S.mjs");
  const t = await obterTransacao(getDb(), context.userId, data.id);
  return t ? toTxView(t) : null;
});
export {
  listarTransacoesFn_createServerFn_handler,
  obterTransacaoFn_createServerFn_handler
};
