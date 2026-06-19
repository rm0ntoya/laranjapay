import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { o as objectType, s as stringType, n as numberType } from "../_libs/zod.mjs";
const criarCobrancaFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  valorReais: numberType().positive(),
  descricao: stringType().max(140).optional()
})).handler(createSsrRpc("fda6415c4cc5c43e4d27e1d0790c802f1e9d67a9fa69536533ea6aaa3ce6c5fc"));
const getCobrancaStatusFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(createSsrRpc("75448c9be8f36be3d3cb024c2742fd4abe20c54725ac79ca7ef111a734c740fd"));
createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(createSsrRpc("737411f5b20fc018e13ae40c99abca56c544a23bfdca85938718b208868f7534"));
export {
  criarCobrancaFn as c,
  getCobrancaStatusFn as g
};
