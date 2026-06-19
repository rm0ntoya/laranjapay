import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { o as objectType, s as stringType, n as numberType } from "../_libs/zod.mjs";
const listarProdutosFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("740c67c5f24473cfe2a69b2ae27cf2207516ba7570551ebd189ddca517701edf"));
const criarProdutoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  name: stringType().min(1).max(120),
  description: stringType().max(500).optional(),
  priceCents: numberType().int().positive(),
  imageAssetId: stringType().uuid().optional()
})).handler(createSsrRpc("3ea85fa9d09f64de47872095dac631851440ad1b1b60b1df7bc1eb721497b14f"));
createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid(),
  name: stringType().min(1).max(120).optional(),
  description: stringType().max(500).optional(),
  priceCents: numberType().int().positive().optional(),
  imageAssetId: stringType().uuid().nullable().optional()
})).handler(createSsrRpc("6ad8e319b9706b346c971428ea7801dcbf4c2acd76a82e187ea3171bb50ce99f"));
const arquivarProdutoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(createSsrRpc("e5a19ea52471d7a6de7f564e24baf486c3857a326a0bd3ed9cc3c913f69d05fa"));
export {
  arquivarProdutoFn as a,
  criarProdutoFn as c,
  listarProdutosFn as l
};
