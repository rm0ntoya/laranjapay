import { a as adminMiddleware, c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { o as objectType, e as enumType, s as stringType, n as numberType } from "../_libs/zod.mjs";
const uid = objectType({
  userId: stringType().uuid()
});
const listarUsuariosFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(objectType({
  q: stringType().max(120).optional(),
  status: enumType(["active", "suspended"]).optional(),
  kyc: enumType(["pending", "in_review", "approved", "rejected"]).optional(),
  limit: numberType().int().optional(),
  offset: numberType().int().optional()
})).handler(createSsrRpc("1fff3d3a406fa849b29abce42a8fd231bc0b3c1e6391adf3fafca068ae97c9a8"));
const detalheUsuarioFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(uid).handler(createSsrRpc("de05a4f782de2cadbc89c2fbd32bd8865d79146d896886555e4727eea77095c6"));
const suspenderUsuarioFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(uid).handler(createSsrRpc("b21d8d8dfe58d93e444119e3d02028615df3d2eaedf71ec0e5f709dd1f766254"));
const reativarUsuarioFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(uid).handler(createSsrRpc("df12594564d91b2a2bbd3921f18151a22014a551c9e7d70f4dc530d379b563b9"));
const ajustarLimiteFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid(),
  cents: numberType().int().min(0)
})).handler(createSsrRpc("001e3175389f720b615f84c3d09f90d03570e3da02a34f56866973a63b2d453b"));
const revisarKycFn = createServerFn({
  method: "POST"
}).middleware([adminMiddleware]).inputValidator(objectType({
  userId: stringType().uuid(),
  decisao: enumType(["approved", "rejected"])
})).handler(createSsrRpc("abbf089a02e1e76c188fe2a614c9bdb7560daac4d350ba79820c497205ac23bc"));
const montarDossieFn = createServerFn({
  method: "GET"
}).middleware([adminMiddleware]).inputValidator(uid).handler(createSsrRpc("c7e85ebcb2b1b577f2c3fa2ca3a6d7f5a9b3de5e049cf5710d9e2ef3d29614a9"));
export {
  revisarKycFn as a,
  ajustarLimiteFn as b,
  detalheUsuarioFn as d,
  listarUsuariosFn as l,
  montarDossieFn as m,
  reativarUsuarioFn as r,
  suspenderUsuarioFn as s
};
