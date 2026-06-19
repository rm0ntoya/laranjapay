import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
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
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const listarCuponsFn_createServerFn_handler = createServerRpc({
  id: "2ec99ba1f1a17c8374682bf6a43bef241b6b3d1e704cd46766e6940ce579f543",
  name: "listarCuponsFn",
  filename: "src/lib/api/coupon.functions.ts"
}, (opts) => listarCuponsFn.__executeServer(opts));
const listarCuponsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listarCuponsFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarCupons
  } = await import("./coupon-DGo_vK0Q.mjs");
  return listarCupons(getDb(), context.userId);
});
const criarCupomFn_createServerFn_handler = createServerRpc({
  id: "7f2979fc347c8ae15dbf82a1e44a935d061354d8fb1182497f96afa7220ce555",
  name: "criarCupomFn",
  filename: "src/lib/api/coupon.functions.ts"
}, (opts) => criarCupomFn.__executeServer(opts));
const criarCupomFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  code: stringType().min(1).max(40),
  discountType: enumType(["percent", "fixed"]),
  discountValue: numberType().int().positive(),
  paymentLinkId: stringType().uuid().nullable().optional(),
  maxRedemptions: numberType().int().nonnegative().nullable().optional(),
  expiresAt: stringType().datetime().nullable().optional()
})).handler(criarCupomFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    criarCupom
  } = await import("./coupon-DGo_vK0Q.mjs");
  return criarCupom(getDb(), {
    userId: context.userId,
    code: data.code,
    discountType: data.discountType,
    discountValue: data.discountValue,
    paymentLinkId: data.paymentLinkId ?? null,
    maxRedemptions: data.maxRedemptions ?? null,
    expiresAt: data.expiresAt ? new Date(data.expiresAt) : null
  });
});
const excluirCupomFn_createServerFn_handler = createServerRpc({
  id: "f1f05d157f7376090e81da7ceba71eebd2d3156ec159bf5a3e3fe9780c60661f",
  name: "excluirCupomFn",
  filename: "src/lib/api/coupon.functions.ts"
}, (opts) => excluirCupomFn.__executeServer(opts));
const excluirCupomFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(excluirCupomFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    excluirCupom
  } = await import("./coupon-DGo_vK0Q.mjs");
  await excluirCupom(getDb(), {
    userId: context.userId,
    id: data.id
  });
  return {
    ok: true
  };
});
export {
  criarCupomFn_createServerFn_handler,
  excluirCupomFn_createServerFn_handler,
  listarCuponsFn_createServerFn_handler
};
