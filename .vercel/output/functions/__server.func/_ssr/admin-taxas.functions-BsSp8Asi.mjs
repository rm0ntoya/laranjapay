import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as adminMiddleware } from "./admin.functions-lx9n4r-1.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, n as numberType, s as stringType } from "../_libs/zod.mjs";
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
const schedule = objectType({
  percentBps: numberType().int().min(0).max(9999),
  fixedCents: numberType().int().min(0)
});
const config = objectType({
  cashIn: schedule,
  cashOut: schedule
});
async function audit(context, action, resource) {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    adminAudit
  } = await import("./access-Bg6qJck1.mjs");
  await adminAudit(getDb(), {
    actorUserId: context.adminUserId,
    action,
    resource,
    ip: context.ip,
    userAgent: context.userAgent,
    result: "success"
  });
}
const getTaxasFn_createServerFn_handler = createServerRpc({
  id: "7453064c29b514e2418714c178be224a050fc1167f9a094dbd6e32d6d6f84335",
  name: "getTaxasFn",
  filename: "src/lib/api/admin-taxas.functions.ts"
}, (opts) => getTaxasFn.__executeServer(opts));
const getTaxasFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).handler(getTaxasFn_createServerFn_handler, async () => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getGlobalFeeConfig
  } = await import("./fee-B6O1z0Y9.mjs");
  return {
    global: await getGlobalFeeConfig(getDb())
  };
});
const setTaxaGlobalFn_createServerFn_handler = createServerRpc({
  id: "fc212bb1c5f025bb97fc62b9ef6434416eac6b61e29c0678d5f17918cd04c1b2",
  name: "setTaxaGlobalFn",
  filename: "src/lib/api/admin-taxas.functions.ts"
}, (opts) => setTaxaGlobalFn.__executeServer(opts));
const setTaxaGlobalFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(config).handler(setTaxaGlobalFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    setGlobalFeeConfig
  } = await import("./fee-B6O1z0Y9.mjs");
  await setGlobalFeeConfig(getDb(), data);
  await audit(context, "admin.fees.global", "global");
  return {
    ok: true
  };
});
const patch = objectType({
  cashInPercentBps: numberType().int().min(0).max(9999).nullable().optional(),
  cashInFixedCents: numberType().int().min(0).nullable().optional(),
  cashOutPercentBps: numberType().int().min(0).max(9999).nullable().optional(),
  cashOutFixedCents: numberType().int().min(0).nullable().optional()
});
const getUserFeesFn_createServerFn_handler = createServerRpc({
  id: "ec0129ec03c7fb484ed368d6ef8d4a66be4ec1bcdfd5d8debb4cc1cf1406cdb4",
  name: "getUserFeesFn",
  filename: "src/lib/api/admin-taxas.functions.ts"
}, (opts) => getUserFeesFn.__executeServer(opts));
const getUserFeesFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid()
})).handler(getUserFeesFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getUserFees
  } = await import("./fee-B6O1z0Y9.mjs");
  return getUserFees(getDb(), data.userId);
});
const setUserFeesFn_createServerFn_handler = createServerRpc({
  id: "6b44dfa0836787e16ce44da25d569cf34943f181a2b6e20ff0c52fe233edad21",
  name: "setUserFeesFn",
  filename: "src/lib/api/admin-taxas.functions.ts"
}, (opts) => setUserFeesFn.__executeServer(opts));
const setUserFeesFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid()
}).and(patch)).handler(setUserFeesFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    userId,
    ...rest
  } = data;
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    setUserFees
  } = await import("./fee-B6O1z0Y9.mjs");
  await setUserFees(getDb(), userId, rest);
  await audit(context, "admin.fees.user", userId);
  return {
    ok: true
  };
});
const clearUserFeesFn_createServerFn_handler = createServerRpc({
  id: "cd94db79f9e397ce5b8daf367f041c1d5cd446c371539fe5159ca91f56e4ecf2",
  name: "clearUserFeesFn",
  filename: "src/lib/api/admin-taxas.functions.ts"
}, (opts) => clearUserFeesFn.__executeServer(opts));
const clearUserFeesFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid()
})).handler(clearUserFeesFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    clearUserFees
  } = await import("./fee-B6O1z0Y9.mjs");
  await clearUserFees(getDb(), data.userId);
  await audit(context, "admin.fees.user.clear", data.userId);
  return {
    ok: true
  };
});
export {
  clearUserFeesFn_createServerFn_handler,
  getTaxasFn_createServerFn_handler,
  getUserFeesFn_createServerFn_handler,
  setTaxaGlobalFn_createServerFn_handler,
  setUserFeesFn_createServerFn_handler
};
