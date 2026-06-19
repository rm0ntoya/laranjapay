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
const listarTicketsFn_createServerFn_handler = createServerRpc({
  id: "fb5ce1dcd5123b1e1282118806ea61a783e3949d9f15246cd81c0cb52db69ee4",
  name: "listarTicketsFn",
  filename: "src/lib/api/suporte.functions.ts"
}, (opts) => listarTicketsFn.__executeServer(opts));
const listarTicketsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listarTicketsFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarTickets
  } = await import("./suporte-1qK33t6k.mjs");
  const db = getDb();
  const userId = context.userId;
  return listarTickets(db, userId);
});
const criarTicketFn_createServerFn_handler = createServerRpc({
  id: "5c7560f2ce207209760247b7430f952a35dc7c45ed28750fce1720fef0800913",
  name: "criarTicketFn",
  filename: "src/lib/api/suporte.functions.ts"
}, (opts) => criarTicketFn.__executeServer(opts));
const criarTicketFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  assunto: stringType().min(1),
  descricao: stringType().min(1)
})).handler(criarTicketFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    criarTicket
  } = await import("./suporte-1qK33t6k.mjs");
  const db = getDb();
  const userId = context.userId;
  return criarTicket(db, userId, data);
});
export {
  criarTicketFn_createServerFn_handler,
  listarTicketsFn_createServerFn_handler
};
