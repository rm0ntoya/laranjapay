import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as adminMiddleware } from "./admin.functions-lx9n4r-1.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType, n as numberType, e as enumType } from "../_libs/zod.mjs";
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
const uid = objectType({
  userId: stringType().uuid()
});
const listarUsuariosFn_createServerFn_handler = createServerRpc({
  id: "1fff3d3a406fa849b29abce42a8fd231bc0b3c1e6391adf3fafca068ae97c9a8",
  name: "listarUsuariosFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => listarUsuariosFn.__executeServer(opts));
const listarUsuariosFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(objectType({
  q: stringType().max(120).optional(),
  status: enumType(["active", "suspended"]).optional(),
  kyc: enumType(["pending", "in_review", "approved", "rejected"]).optional(),
  limit: numberType().int().optional(),
  offset: numberType().int().optional()
})).handler(listarUsuariosFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarUsuarios
  } = await import("./usuarios-XiF8_-3u.mjs");
  return listarUsuarios(getDb(), data);
});
const detalheUsuarioFn_createServerFn_handler = createServerRpc({
  id: "de05a4f782de2cadbc89c2fbd32bd8865d79146d896886555e4727eea77095c6",
  name: "detalheUsuarioFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => detalheUsuarioFn.__executeServer(opts));
const detalheUsuarioFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(uid).handler(detalheUsuarioFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    detalheUsuario
  } = await import("./usuarios-XiF8_-3u.mjs");
  return detalheUsuario(getDb(), data.userId);
});
async function audit(context, action, userId) {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    adminAudit
  } = await import("./access-Bg6qJck1.mjs");
  await adminAudit(getDb(), {
    actorUserId: context.adminUserId,
    action,
    resource: userId,
    ip: context.ip,
    userAgent: context.userAgent,
    result: "success"
  });
}
const suspenderUsuarioFn_createServerFn_handler = createServerRpc({
  id: "b21d8d8dfe58d93e444119e3d02028615df3d2eaedf71ec0e5f709dd1f766254",
  name: "suspenderUsuarioFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => suspenderUsuarioFn.__executeServer(opts));
const suspenderUsuarioFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(uid).handler(suspenderUsuarioFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    suspenderUsuario
  } = await import("./usuarios-XiF8_-3u.mjs");
  await suspenderUsuario(getDb(), data.userId);
  await audit(context, "admin.user.suspend", data.userId);
  return {
    ok: true
  };
});
const reativarUsuarioFn_createServerFn_handler = createServerRpc({
  id: "df12594564d91b2a2bbd3921f18151a22014a551c9e7d70f4dc530d379b563b9",
  name: "reativarUsuarioFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => reativarUsuarioFn.__executeServer(opts));
const reativarUsuarioFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(uid).handler(reativarUsuarioFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    reativarUsuario
  } = await import("./usuarios-XiF8_-3u.mjs");
  await reativarUsuario(getDb(), data.userId);
  await audit(context, "admin.user.reactivate", data.userId);
  return {
    ok: true
  };
});
const ajustarLimiteFn_createServerFn_handler = createServerRpc({
  id: "001e3175389f720b615f84c3d09f90d03570e3da02a34f56866973a63b2d453b",
  name: "ajustarLimiteFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => ajustarLimiteFn.__executeServer(opts));
const ajustarLimiteFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid(),
  cents: numberType().int().min(0)
})).handler(ajustarLimiteFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    ajustarLimiteDiario
  } = await import("./usuarios-XiF8_-3u.mjs");
  await ajustarLimiteDiario(getDb(), data.userId, data.cents);
  await audit(context, "admin.user.limit", data.userId);
  return {
    ok: true
  };
});
const revisarKycFn_createServerFn_handler = createServerRpc({
  id: "abbf089a02e1e76c188fe2a614c9bdb7560daac4d350ba79820c497205ac23bc",
  name: "revisarKycFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => revisarKycFn.__executeServer(opts));
const revisarKycFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid(),
  decisao: enumType(["approved", "rejected"])
})).handler(revisarKycFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    revisarKyc
  } = await import("./usuarios-XiF8_-3u.mjs");
  await revisarKyc(getDb(), data.userId, data.decisao);
  await audit(context, "admin.user.kyc", data.userId);
  return {
    ok: true
  };
});
const montarDossieFn_createServerFn_handler = createServerRpc({
  id: "c7e85ebcb2b1b577f2c3fa2ca3a6d7f5a9b3de5e049cf5710d9e2ef3d29614a9",
  name: "montarDossieFn",
  filename: "src/lib/api/admin-usuarios.functions.ts"
}, (opts) => montarDossieFn.__executeServer(opts));
const montarDossieFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(uid).handler(montarDossieFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    montarDossie
  } = await import("./usuarios-XiF8_-3u.mjs");
  const dossie = await montarDossie(getDb(), data.userId);
  await audit(context, "admin.user.dossie", data.userId);
  return dossie;
});
export {
  ajustarLimiteFn_createServerFn_handler,
  detalheUsuarioFn_createServerFn_handler,
  listarUsuariosFn_createServerFn_handler,
  montarDossieFn_createServerFn_handler,
  reativarUsuarioFn_createServerFn_handler,
  revisarKycFn_createServerFn_handler,
  suspenderUsuarioFn_createServerFn_handler
};
