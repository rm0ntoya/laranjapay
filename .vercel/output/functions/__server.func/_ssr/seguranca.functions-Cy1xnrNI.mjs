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
const definirPinFn_createServerFn_handler = createServerRpc({
  id: "e5a261cb25c950db05cf22a9edf4eba3aadc3fcc98ec02ab318144c2c96bcce8",
  name: "definirPinFn",
  filename: "src/lib/api/seguranca.functions.ts"
}, (opts) => definirPinFn.__executeServer(opts));
const definirPinFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  pin: stringType().regex(/^\d{6}$/),
  // chave atual: obrigatória quando já existe um PIN (troca). Opcional no primeiro cadastro.
  pinAtual: stringType().regex(/^\d{6}$/).optional()
})).handler(definirPinFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    changeSecurityKey
  } = await import("./security-key-CT4jgula.mjs");
  await changeSecurityKey(getDb(), context.userId, {
    pin: data.pin,
    pinAtual: data.pinAtual
  });
  return {
    ok: true
  };
});
const statusSegurancaFn_createServerFn_handler = createServerRpc({
  id: "5df567b33282045e93475ad3c26ca97931d017e3f56b645a84beee6805faecdf",
  name: "statusSegurancaFn",
  filename: "src/lib/api/seguranca.functions.ts"
}, (opts) => statusSegurancaFn.__executeServer(opts));
const statusSegurancaFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(statusSegurancaFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    assertKycApproved
  } = await import("./gating-DdnEaW43.mjs");
  const {
    eq
  } = await import("../_libs/drizzle-orm.mjs").then(function(n) {
    return n.B;
  });
  const {
    securityKeys
  } = await import("./index-B56J1pmb.mjs").then((n) => n.s);
  const db = getDb();
  const userId = context.userId;
  let docOk = false;
  try {
    await assertKycApproved(db, userId);
    docOk = true;
  } catch {
    docOk = false;
  }
  const [row] = await db.select({
    userId: securityKeys.userId
  }).from(securityKeys).where(eq(securityKeys.userId, userId));
  const pinOk = !!row;
  return {
    docOk,
    pinOk,
    twoFaOk: false
  };
});
export {
  definirPinFn_createServerFn_handler,
  statusSegurancaFn_createServerFn_handler
};
