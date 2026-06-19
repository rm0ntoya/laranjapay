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
const MINUTO_MS = 60 * 1e3;
const HORA_MS = 60 * MINUTO_MS;
const DIA_MS = 24 * HORA_MS;
function tempoRelativo(data, agora = /* @__PURE__ */ new Date()) {
  const diffMs = agora.getTime() - data.getTime();
  if (diffMs < MINUTO_MS) return "agora";
  if (diffMs < HORA_MS) return `há ${Math.floor(diffMs / MINUTO_MS)} min`;
  if (diffMs < DIA_MS) return `há ${Math.floor(diffMs / HORA_MS)} h`;
  if (diffMs < 2 * DIA_MS) return "ontem";
  return `há ${Math.floor(diffMs / DIA_MS)} d`;
}
function toView(n) {
  return {
    id: n.id,
    titulo: n.titulo,
    mensagem: n.mensagem,
    tempo: tempoRelativo(n.createdAt),
    lida: n.lida
  };
}
const listarNotificacoesFn_createServerFn_handler = createServerRpc({
  id: "7fce675cb532fa8fda2a0eabc9437da8a5f23cbabcccdf4c2edb2710f3c30aa9",
  name: "listarNotificacoesFn",
  filename: "src/lib/api/notificacoes.functions.ts"
}, (opts) => listarNotificacoesFn.__executeServer(opts));
const listarNotificacoesFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listarNotificacoesFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarNotificacoes
  } = await import("./notificacoes-B47GDz5h.mjs");
  const db = getDb();
  const userId = context.userId;
  const notificacoes = await listarNotificacoes(db, userId);
  return notificacoes.map(toView);
});
const contarNaoLidasFn_createServerFn_handler = createServerRpc({
  id: "6dec6cc875d357fab5a96230d47968c5423aa07b44209002ba036b5d68092085",
  name: "contarNaoLidasFn",
  filename: "src/lib/api/notificacoes.functions.ts"
}, (opts) => contarNaoLidasFn.__executeServer(opts));
const contarNaoLidasFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(contarNaoLidasFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    contarNaoLidas
  } = await import("./notificacoes-B47GDz5h.mjs");
  const db = getDb();
  const userId = context.userId;
  const count = await contarNaoLidas(db, userId);
  return {
    count
  };
});
const marcarLidaFn_createServerFn_handler = createServerRpc({
  id: "7c31f3609045f89653a4dd2312c30db7e15c09e94f0e8369ca5d6ceacf7a08b9",
  name: "marcarLidaFn",
  filename: "src/lib/api/notificacoes.functions.ts"
}, (opts) => marcarLidaFn.__executeServer(opts));
const marcarLidaFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(marcarLidaFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    marcarComoLida
  } = await import("./notificacoes-B47GDz5h.mjs");
  const db = getDb();
  const userId = context.userId;
  const notificacao = await marcarComoLida(db, userId, data.id);
  return toView(notificacao);
});
export {
  contarNaoLidasFn_createServerFn_handler,
  listarNotificacoesFn_createServerFn_handler,
  marcarLidaFn_createServerFn_handler
};
