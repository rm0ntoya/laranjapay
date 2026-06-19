import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType, n as numberType } from "../_libs/zod.mjs";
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
const listarProdutosFn_createServerFn_handler = createServerRpc({
  id: "740c67c5f24473cfe2a69b2ae27cf2207516ba7570551ebd189ddca517701edf",
  name: "listarProdutosFn",
  filename: "src/lib/api/product.functions.ts"
}, (opts) => listarProdutosFn.__executeServer(opts));
const listarProdutosFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listarProdutosFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarProdutos
  } = await import("./product-aSBm7NbX.mjs");
  return listarProdutos(getDb(), context.userId);
});
const criarProdutoFn_createServerFn_handler = createServerRpc({
  id: "3ea85fa9d09f64de47872095dac631851440ad1b1b60b1df7bc1eb721497b14f",
  name: "criarProdutoFn",
  filename: "src/lib/api/product.functions.ts"
}, (opts) => criarProdutoFn.__executeServer(opts));
const criarProdutoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  name: stringType().min(1).max(120),
  description: stringType().max(500).optional(),
  priceCents: numberType().int().positive(),
  imageAssetId: stringType().uuid().optional()
})).handler(criarProdutoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    criarProduto
  } = await import("./product-aSBm7NbX.mjs");
  return criarProduto(getDb(), {
    userId: context.userId,
    ...data
  });
});
const atualizarProdutoFn_createServerFn_handler = createServerRpc({
  id: "6ad8e319b9706b346c971428ea7801dcbf4c2acd76a82e187ea3171bb50ce99f",
  name: "atualizarProdutoFn",
  filename: "src/lib/api/product.functions.ts"
}, (opts) => atualizarProdutoFn.__executeServer(opts));
const atualizarProdutoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid(),
  name: stringType().min(1).max(120).optional(),
  description: stringType().max(500).optional(),
  priceCents: numberType().int().positive().optional(),
  imageAssetId: stringType().uuid().nullable().optional()
})).handler(atualizarProdutoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    atualizarProduto
  } = await import("./product-aSBm7NbX.mjs");
  return atualizarProduto(getDb(), {
    userId: context.userId,
    ...data
  });
});
const arquivarProdutoFn_createServerFn_handler = createServerRpc({
  id: "e5a19ea52471d7a6de7f564e24baf486c3857a326a0bd3ed9cc3c913f69d05fa",
  name: "arquivarProdutoFn",
  filename: "src/lib/api/product.functions.ts"
}, (opts) => arquivarProdutoFn.__executeServer(opts));
const arquivarProdutoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(arquivarProdutoFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    arquivarProduto
  } = await import("./product-aSBm7NbX.mjs");
  await arquivarProduto(getDb(), {
    userId: context.userId,
    id: data.id
  });
  return {
    ok: true
  };
});
export {
  arquivarProdutoFn_createServerFn_handler,
  atualizarProdutoFn_createServerFn_handler,
  criarProdutoFn_createServerFn_handler,
  listarProdutosFn_createServerFn_handler
};
