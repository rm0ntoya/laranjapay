import { a as adminMiddleware, c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { o as objectType, s as stringType, n as numberType } from "../_libs/zod.mjs";
const schedule = objectType({
  percentBps: numberType().int().min(0).max(9999),
  fixedCents: numberType().int().min(0)
});
const config = objectType({
  cashIn: schedule,
  cashOut: schedule
});
const getTaxasFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).handler(createSsrRpc("7453064c29b514e2418714c178be224a050fc1167f9a094dbd6e32d6d6f84335"));
const setTaxaGlobalFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(config).handler(createSsrRpc("fc212bb1c5f025bb97fc62b9ef6434416eac6b61e29c0678d5f17918cd04c1b2"));
const patch = objectType({
  cashInPercentBps: numberType().int().min(0).max(9999).nullable().optional(),
  cashInFixedCents: numberType().int().min(0).nullable().optional(),
  cashOutPercentBps: numberType().int().min(0).max(9999).nullable().optional(),
  cashOutFixedCents: numberType().int().min(0).nullable().optional()
});
const getUserFeesFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid()
})).handler(createSsrRpc("ec0129ec03c7fb484ed368d6ef8d4a66be4ec1bcdfd5d8debb4cc1cf1406cdb4"));
const setUserFeesFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid()
}).and(patch)).handler(createSsrRpc("6b44dfa0836787e16ce44da25d569cf34943f181a2b6e20ff0c52fe233edad21"));
const clearUserFeesFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid()
})).handler(createSsrRpc("cd94db79f9e397ce5b8daf367f041c1d5cd446c371539fe5159ca91f56e4ecf2"));
export {
  setUserFeesFn as a,
  getUserFeesFn as b,
  clearUserFeesFn as c,
  getTaxasFn as g,
  setTaxaGlobalFn as s
};
