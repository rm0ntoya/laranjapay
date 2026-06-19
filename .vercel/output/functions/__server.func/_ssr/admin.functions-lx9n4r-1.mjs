import { T as TSS_SERVER_FUNCTION, c as createServerFn, g as getServerFnById, a as createMiddleware } from "./server-BxFQHpYz.mjs";
import { o as objectType, e as enumType } from "../_libs/zod.mjs";
var createSsrRpc = (functionId) => {
  const url = "/_serverFn/" + functionId;
  const serverFnMeta = { id: functionId };
  const fn = async (...args) => {
    return (await getServerFnById(functionId))(...args);
  };
  return Object.assign(fn, {
    url,
    serverFnMeta,
    [TSS_SERVER_FUNCTION]: true
  });
};
const adminMiddleware = createMiddleware({
  type: "function"
}).server(async ({
  next
}) => {
  const {
    requireUserId
  } = await import("./session-C59decqQ.mjs");
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    assertAdmin
  } = await import("./access-Bg6qJck1.mjs");
  const {
    getRequestHeaders
  } = await import("./server-BxFQHpYz.mjs").then(function(n) {
    return n.b;
  });
  const {
    clientIpFrom
  } = await import("./rate-limit-DCXYZRUs.mjs");
  const userId = await requireUserId();
  await assertAdmin(getDb(), userId);
  const headers = getRequestHeaders();
  const ip = clientIpFrom(headers);
  const userAgent = String(headers["user-agent"] ?? "");
  return next({
    context: {
      adminUserId: userId,
      ip,
      userAgent
    }
  });
});
const getAdminFn = createServerFn({
  method: "GET"
}).handler(createSsrRpc("1364631e649e4b2c73ac3aee6f75ee4a6f128c97f628c9bcc29cf34c18bd2072"));
const getAdminMetricsFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(objectType({
  periodo: enumType(["hoje", "7d", "30d", "total"])
})).handler(createSsrRpc("8cd74403197a052e8729c0866a236a5b8ba5d2d92a6e28d4cc9eb7e2ca670d99"));
const getAdminBalanceFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).handler(createSsrRpc("3b6ffe3ddd153ce27c707262c8a5d1638b6e7403c56f6e8da5514760796da32c"));
export {
  adminMiddleware as a,
  getAdminMetricsFn as b,
  createSsrRpc as c,
  getAdminBalanceFn as d,
  getAdminFn as g
};
