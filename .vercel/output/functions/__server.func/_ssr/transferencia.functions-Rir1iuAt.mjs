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
const resolveUsernameFn_createServerFn_handler = createServerRpc({
  id: "0fd053402fc08dce754951ac895f213e99c1b12b2e0f2d6159b1e8a75250eb04",
  name: "resolveUsernameFn",
  filename: "src/lib/api/transferencia.functions.ts"
}, (opts) => resolveUsernameFn.__executeServer(opts));
const resolveUsernameFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  username: stringType().min(1)
})).handler(resolveUsernameFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    buscarPorUsername
  } = await import("./username-BHoJkVDh.mjs");
  const db = getDb();
  const found = await buscarPorUsername(db, data.username);
  if (!found || found.id === context.userId) return null;
  return {
    id: found.id,
    username: found.username,
    nome: found.nome,
    iniciais: found.iniciais
  };
});
const criarTransferenciaInternaFn_createServerFn_handler = createServerRpc({
  id: "08bcc1697c9b57fc51a59c55770523b0f9a221229e6b8ba68d84410dc408f464",
  name: "criarTransferenciaInternaFn",
  filename: "src/lib/api/transferencia.functions.ts"
}, (opts) => criarTransferenciaInternaFn.__executeServer(opts));
const criarTransferenciaInternaFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  toUserId: stringType().uuid(),
  toUsername: stringType().min(1),
  valorReais: numberType().positive(),
  securityKey: stringType().length(6),
  idempotencyKey: stringType().uuid()
})).handler(criarTransferenciaInternaFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    checkRateLimit
  } = await import("./rate-limit-DCXYZRUs.mjs");
  const {
    DomainError
  } = await import("./errors-DCp6SoFk.mjs");
  if (!checkRateLimit(`transferencia:${context.userId}`, {
    limit: 10,
    windowMs: 6e4
  })) {
    throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
  }
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    verifySecurityKey
  } = await import("./security-key-CT4jgula.mjs");
  const {
    transferirInterno
  } = await import("./transferencia-interna-DCy5HMo4.mjs");
  const {
    assertKycApproved
  } = await import("./gating-DdnEaW43.mjs");
  const {
    buscarPorUsername
  } = await import("./username-BHoJkVDh.mjs");
  const {
    reaisToCents,
    centsToReais
  } = await import("./money-BjVQQeBy.mjs");
  const db = getDb();
  await assertKycApproved(db, context.userId);
  const ok = await verifySecurityKey(db, context.userId, data.securityKey);
  if (!ok) {
    const {
      SecurityKeyError
    } = await import("./errors-DCp6SoFk.mjs");
    throw new SecurityKeyError();
  }
  const recipient = await buscarPorUsername(db, data.toUsername);
  if (!recipient || recipient.id !== data.toUserId) {
    throw new DomainError("destinatário não encontrado ou inativo", "RECIPIENT_NOT_FOUND");
  }
  const {
    users
  } = await import("./index-B56J1pmb.mjs").then((n) => n.s);
  const {
    eq
  } = await import("../_libs/drizzle-orm.mjs").then(function(n) {
    return n.B;
  });
  const [senderRow] = await db.select({
    username: users.username
  }).from(users).where(eq(users.id, context.userId));
  const fromUsername = senderRow?.username ?? context.userId;
  const result = await transferirInterno(db, {
    fromUserId: context.userId,
    toUserId: data.toUserId,
    fromUsername,
    toUsername: recipient.username,
    amountCents: reaisToCents(data.valorReais),
    idempotencyKey: data.idempotencyKey
  });
  return {
    outTxId: result.outTxId,
    valor: centsToReais(reaisToCents(data.valorReais)),
    duplicate: result.duplicate
  };
});
export {
  criarTransferenciaInternaFn_createServerFn_handler,
  resolveUsernameFn_createServerFn_handler
};
