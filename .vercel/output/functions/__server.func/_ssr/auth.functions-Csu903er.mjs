import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, l as literalType, s as stringType } from "../_libs/zod.mjs";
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
const signupFn_createServerFn_handler = createServerRpc({
  id: "a88f677a792ca3f79cf45d7541c149ee716e83dfe8b081b6fa6598f06220adbb",
  name: "signupFn",
  filename: "src/lib/api/auth.functions.ts"
}, (opts) => signupFn.__executeServer(opts));
const signupFn = createServerFn({
  method: "POST"
}).inputValidator(objectType({
  email: stringType().email(),
  cpf: stringType(),
  password: stringType().min(8),
  username: stringType(),
  aceiteTermos: literalType(true)
})).handler(signupFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getRequestHeaders
  } = await import("./server-BxFQHpYz.mjs").then(function(n) {
    return n.b;
  });
  const {
    checkRateLimit,
    clientIpFrom
  } = await import("./rate-limit-DCXYZRUs.mjs");
  const {
    DomainError
  } = await import("./errors-DCp6SoFk.mjs");
  const ip = clientIpFrom(getRequestHeaders());
  if (!checkRateLimit(`signup:${ip}`, {
    limit: 5,
    windowMs: 6e4
  })) {
    throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
  }
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    signup
  } = await import("./auth-DLe0Va9v.mjs");
  const {
    setSession
  } = await import("./session-C59decqQ.mjs");
  const {
    aceiteTermos,
    ...signupData
  } = data;
  const u = await signup(getDb(), signupData);
  await setSession(u.id);
  return {
    ok: true,
    userId: u.id
  };
});
const loginFn_createServerFn_handler = createServerRpc({
  id: "1410941f1858cb37e40d4e06d89f57bbd74c19e08216943094c08119d7d94236",
  name: "loginFn",
  filename: "src/lib/api/auth.functions.ts"
}, (opts) => loginFn.__executeServer(opts));
const loginFn = createServerFn({
  method: "POST"
}).inputValidator(objectType({
  identifier: stringType().min(1),
  password: stringType()
})).handler(loginFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getRequestHeaders
  } = await import("./server-BxFQHpYz.mjs").then(function(n) {
    return n.b;
  });
  const {
    checkRateLimit,
    clientIpFrom
  } = await import("./rate-limit-DCXYZRUs.mjs");
  const {
    DomainError
  } = await import("./errors-DCp6SoFk.mjs");
  const headers = getRequestHeaders();
  const ip = clientIpFrom(headers);
  const userAgent = String(headers["user-agent"] ?? "");
  if (!checkRateLimit(`login:${ip}`, {
    limit: 10,
    windowMs: 6e4
  })) {
    throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
  }
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    login
  } = await import("./auth-DLe0Va9v.mjs");
  const {
    setSession
  } = await import("./session-C59decqQ.mjs");
  const {
    recordLoginEvent
  } = await import("./login-events-DWaPEwUn.mjs");
  const db = getDb();
  const u = await login(db, data.identifier, data.password);
  try {
    await recordLoginEvent(db, {
      userId: u?.id ?? null,
      identifier: data.identifier,
      ip,
      userAgent,
      success: !!u
    });
  } catch (err) {
    console.error("[login] recordLoginEvent falhou", String(err));
  }
  if (!u) return {
    ok: false
  };
  await setSession(u.id);
  return {
    ok: true,
    userId: u.id
  };
});
const logoutFn_createServerFn_handler = createServerRpc({
  id: "2e0d99256c909847a98d4f611d1fd1e487b6962fad37b282307519b357797cfc",
  name: "logoutFn",
  filename: "src/lib/api/auth.functions.ts"
}, (opts) => logoutFn.__executeServer(opts));
const logoutFn = createServerFn({
  method: "POST"
}).handler(logoutFn_createServerFn_handler, async () => {
  const {
    clearSession
  } = await import("./session-C59decqQ.mjs");
  await clearSession();
  return {
    ok: true
  };
});
const getUserIdFn_createServerFn_handler = createServerRpc({
  id: "5d0a40c6dadaaaff62281e487ddae13212eec7c730cb8caa15d45237cbea5be2",
  name: "getUserIdFn",
  filename: "src/lib/api/auth.functions.ts"
}, (opts) => getUserIdFn.__executeServer(opts));
const getUserIdFn = createServerFn({
  method: "GET"
}).handler(getUserIdFn_createServerFn_handler, async () => {
  const {
    getUserId
  } = await import("./session-C59decqQ.mjs");
  const userId = await getUserId() ?? null;
  if (!userId) return {
    userId: null,
    kycStatus: null
  };
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    users
  } = await import("./index-B56J1pmb.mjs").then((n) => n.s);
  const {
    eq
  } = await import("../_libs/drizzle-orm.mjs").then(function(n) {
    return n.B;
  });
  const [u] = await getDb().select({
    kycStatus: users.kycStatus
  }).from(users).where(eq(users.id, userId));
  return {
    userId,
    kycStatus: u?.kycStatus ?? null
  };
});
export {
  getUserIdFn_createServerFn_handler,
  loginFn_createServerFn_handler,
  logoutFn_createServerFn_handler,
  signupFn_createServerFn_handler
};
