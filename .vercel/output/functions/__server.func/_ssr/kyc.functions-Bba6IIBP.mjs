import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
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
const startKycFn_createServerFn_handler = createServerRpc({
  id: "72e9e1fcc402949852d00e2a351f5594c9c3f52cd19ac10110f589a9d0bfcd48",
  name: "startKycFn",
  filename: "src/lib/api/kyc.functions.ts"
}, (opts) => startKycFn.__executeServer(opts));
const startKycFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).handler(startKycFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    startKyc
  } = await import("./kyc-CxI3RJVe.mjs");
  const {
    didit
  } = await import("./instance-CmzxfRUd.mjs");
  const {
    eq
  } = await import("../_libs/drizzle-orm.mjs").then(function(n) {
    return n.B;
  });
  const {
    users
  } = await import("./index-B56J1pmb.mjs").then((n) => n.s);
  const db = getDb();
  const [u] = await db.select({
    email: users.email
  }).from(users).where(eq(users.id, context.userId));
  return startKyc(db, didit, {
    userId: context.userId,
    email: u?.email,
    appUrl: process.env.APP_URL
  });
});
const kycStatusFn_createServerFn_handler = createServerRpc({
  id: "541511e452cf8c35a9f77a635286e51997da5a5a5a8e030f178c4f711fe7be57",
  name: "kycStatusFn",
  filename: "src/lib/api/kyc.functions.ts"
}, (opts) => kycStatusFn.__executeServer(opts));
const kycStatusFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(kycStatusFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    assertKycApproved
  } = await import("./gating-DdnEaW43.mjs");
  try {
    await assertKycApproved(getDb(), context.userId);
    return {
      status: "approved"
    };
  } catch {
    return {
      status: "pending"
    };
  }
});
export {
  kycStatusFn_createServerFn_handler,
  startKycFn_createServerFn_handler
};
