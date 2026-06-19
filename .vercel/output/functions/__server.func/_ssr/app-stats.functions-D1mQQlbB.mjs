import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { a as and, e as eq, c as count, g as gte, s as sql } from "../_libs/drizzle-orm.mjs";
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
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "perf_hooks";
const getAppStatsFn_createServerFn_handler = createServerRpc({
  id: "897c24db4574c0f81fe9f7ba1f0fb01e90c0f29793a28f2ded074b49cd4284cd",
  name: "getAppStatsFn",
  filename: "src/lib/api/app-stats.functions.ts"
}, (opts) => getAppStatsFn.__executeServer(opts));
const getAppStatsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid()
})).handler(getAppStatsFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    apiRequestLogs
  } = await import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g);
  const {
    apiApps
  } = await import("./index-B56J1pmb.mjs").then((n) => n.s);
  const db = getDb();
  const [app] = await db.select({
    id: apiApps.id
  }).from(apiApps).where(and(eq(apiApps.id, data.appId), eq(apiApps.userId, context.userId)));
  if (!app) throw new Error("App não encontrado.");
  const now = /* @__PURE__ */ new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const start30 = new Date(now);
  start30.setDate(start30.getDate() - 29);
  start30.setHours(0, 0, 0, 0);
  const [todayRow] = await db.select({
    count: count()
  }).from(apiRequestLogs).where(and(eq(apiRequestLogs.appId, data.appId), gte(apiRequestLogs.createdAt, startOfDay)));
  const [monthRow] = await db.select({
    count: count()
  }).from(apiRequestLogs).where(and(eq(apiRequestLogs.appId, data.appId), gte(apiRequestLogs.createdAt, start30)));
  const perDay = await db.execute(sql`
      SELECT (created_at AT TIME ZONE 'America/Sao_Paulo')::date::text AS day,
             COUNT(*)::int AS total
      FROM api_request_logs
      WHERE app_id = ${data.appId}
        AND created_at >= ${start30.toISOString()}
      GROUP BY day ORDER BY day ASC
    `);
  const statusBreakdown = await db.execute(sql`
      SELECT status_code, COUNT(*)::int AS total
      FROM api_request_logs
      WHERE app_id = ${data.appId}
        AND created_at >= ${start30.toISOString()}
      GROUP BY status_code ORDER BY total DESC
    `);
  return {
    today: todayRow.count,
    last30Days: monthRow.count,
    perDay,
    statusBreakdown
  };
});
export {
  getAppStatsFn_createServerFn_handler
};
