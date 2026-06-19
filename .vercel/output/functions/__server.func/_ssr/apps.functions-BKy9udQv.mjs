import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { e as enumType, o as objectType, a as arrayType, s as stringType } from "../_libs/zod.mjs";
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
const scopeEnum = enumType(["pix.receive", "pix.send", "balance.read", "transactions.read", "profile.read"]);
const useCaseEnum = enumType(["checkout", "ecommerce", "fintech", "igaming", "infoproduto", "marketplace", "saas", "outro"]).optional();
const createAppFn_createServerFn_handler = createServerRpc({
  id: "f728a64c551c5193072219a2b2759a248596c49b2e41088832e2c2ecb348df77",
  name: "createAppFn",
  filename: "src/lib/api/apps.functions.ts"
}, (opts) => createAppFn.__executeServer(opts));
const createAppFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  name: stringType().min(1).max(80),
  description: stringType().max(200).optional(),
  useCase: useCaseEnum,
  scopes: arrayType(scopeEnum),
  webhookUrl: stringType().url().optional(),
  ipWhitelist: arrayType(stringType()).optional()
})).handler(createAppFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    createApp
  } = await import("./api-apps-omNAMsxo.mjs");
  return createApp(getDb(), {
    userId: context.userId,
    ...data
  });
});
const listAppsFn_createServerFn_handler = createServerRpc({
  id: "7e8b277db915454446f5094d8545428098f06a0a914af6a36cc101bc8226f616",
  name: "listAppsFn",
  filename: "src/lib/api/apps.functions.ts"
}, (opts) => listAppsFn.__executeServer(opts));
const listAppsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listAppsFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listApps
  } = await import("./api-apps-omNAMsxo.mjs");
  return listApps(getDb(), context.userId);
});
const updateAppFn_createServerFn_handler = createServerRpc({
  id: "7c5e102019b76ed4f993cd4db6bce620b622318190c1fb2d5771fef726c54992",
  name: "updateAppFn",
  filename: "src/lib/api/apps.functions.ts"
}, (opts) => updateAppFn.__executeServer(opts));
const updateAppFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid(),
  name: stringType().min(1).max(80).optional(),
  description: stringType().max(200).nullable().optional(),
  useCase: enumType(["checkout", "ecommerce", "fintech", "igaming", "infoproduto", "marketplace", "saas", "outro"]).nullable().optional(),
  webhookUrl: stringType().url().nullable().optional(),
  ipWhitelist: arrayType(stringType()).optional(),
  scopes: arrayType(scopeEnum).optional()
})).handler(updateAppFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    updateApp
  } = await import("./api-apps-omNAMsxo.mjs");
  const {
    appId,
    ...patch
  } = data;
  return updateApp(getDb(), appId, context.userId, patch);
});
const toggleAppFn_createServerFn_handler = createServerRpc({
  id: "5cf20e92c104eb225f48ab3f4ff6e4857dee579dc89771123530d9f20480146a",
  name: "toggleAppFn",
  filename: "src/lib/api/apps.functions.ts"
}, (opts) => toggleAppFn.__executeServer(opts));
const toggleAppFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid()
})).handler(toggleAppFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    toggleApp
  } = await import("./api-apps-omNAMsxo.mjs");
  return toggleApp(getDb(), data.appId, context.userId);
});
const rollCredentialsFn_createServerFn_handler = createServerRpc({
  id: "d8613edef46f8b0233421379fc0aeb7e11f9b65b70327f7323c1571929ced3d0",
  name: "rollCredentialsFn",
  filename: "src/lib/api/apps.functions.ts"
}, (opts) => rollCredentialsFn.__executeServer(opts));
const rollCredentialsFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid()
})).handler(rollCredentialsFn_createServerFn_handler, async ({
  data,
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    rollCredentials
  } = await import("./api-apps-omNAMsxo.mjs");
  return rollCredentials(getDb(), data.appId, context.userId);
});
export {
  createAppFn_createServerFn_handler,
  listAppsFn_createServerFn_handler,
  rollCredentialsFn_createServerFn_handler,
  toggleAppFn_createServerFn_handler,
  updateAppFn_createServerFn_handler
};
