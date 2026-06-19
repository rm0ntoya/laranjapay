import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { a as createMiddleware, c as createServerFn } from "./server-BxFQHpYz.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, e as enumType } from "../_libs/zod.mjs";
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
const getAdminFn_createServerFn_handler = createServerRpc({
  id: "1364631e649e4b2c73ac3aee6f75ee4a6f128c97f628c9bcc29cf34c18bd2072",
  name: "getAdminFn",
  filename: "src/lib/api/admin.functions.ts"
}, (opts) => getAdminFn.__executeServer(opts));
const getAdminFn = createServerFn({
  method: "GET"
}).handler(getAdminFn_createServerFn_handler, async () => {
  const {
    getUserId
  } = await import("./session-C59decqQ.mjs");
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getAdminRole
  } = await import("./access-Bg6qJck1.mjs");
  const userId = await getUserId() ?? null;
  if (!userId) return {
    userId: null,
    role: null
  };
  return {
    userId,
    role: await getAdminRole(getDb(), userId)
  };
});
const getAdminMetricsFn_createServerFn_handler = createServerRpc({
  id: "8cd74403197a052e8729c0866a236a5b8ba5d2d92a6e28d4cc9eb7e2ca670d99",
  name: "getAdminMetricsFn",
  filename: "src/lib/api/admin.functions.ts"
}, (opts) => getAdminMetricsFn.__executeServer(opts));
const getAdminMetricsFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(objectType({
  periodo: enumType(["hoje", "7d", "30d", "total"])
})).handler(getAdminMetricsFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    obterMetricasAdmin
  } = await import("./metrics-Ua25hWQQ.mjs");
  const {
    adminAudit
  } = await import("./access-Bg6qJck1.mjs");
  const db = getDb();
  const metrics = await obterMetricasAdmin(db, data.periodo);
  await adminAudit(db, {
    actorUserId: context.adminUserId,
    action: "admin.metrics.view",
    resource: data.periodo,
    ip: context.ip,
    userAgent: context.userAgent,
    result: "success"
  });
  return metrics;
});
const getAdminBalanceFn_createServerFn_handler = createServerRpc({
  id: "3b6ffe3ddd153ce27c707262c8a5d1638b6e7403c56f6e8da5514760796da32c",
  name: "getAdminBalanceFn",
  filename: "src/lib/api/admin.functions.ts"
}, (opts) => getAdminBalanceFn.__executeServer(opts));
const getAdminBalanceFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).handler(getAdminBalanceFn_createServerFn_handler, async () => {
  const {
    bspay
  } = await import("./instance-C4HzwDgI.mjs");
  try {
    return {
      ok: true,
      ...await bspay.getBalance()
    };
  } catch {
    return {
      ok: false,
      availableCents: 0,
      blockedCents: 0,
      pendingCents: 0,
      totalCents: 0
    };
  }
});
export {
  getAdminBalanceFn_createServerFn_handler,
  getAdminFn_createServerFn_handler,
  getAdminMetricsFn_createServerFn_handler
};
