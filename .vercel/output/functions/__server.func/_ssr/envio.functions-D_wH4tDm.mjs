import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { o as objectType, s as stringType, e as enumType, n as numberType } from "../_libs/zod.mjs";
const criarEnvioFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  valorReais: numberType().positive(),
  pixKey: stringType().min(1),
  pixKeyType: enumType(["cpf", "cnpj", "email", "phone", "random"]),
  recipientName: stringType().min(1),
  securityKey: stringType().length(6),
  idempotencyKey: stringType().uuid()
})).handler(createSsrRpc("383ad6eba996ea56f9cdd419e54ee9ca28e956e22e142370a528d21f9cfed912"));
export {
  criarEnvioFn as c
};
