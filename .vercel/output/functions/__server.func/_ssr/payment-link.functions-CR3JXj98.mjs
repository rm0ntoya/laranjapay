import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { o as objectType, s as stringType, n as numberType, b as booleanType, e as enumType } from "../_libs/zod.mjs";
const baseLinkInput = {
  title: stringType().min(1).max(120),
  description: stringType().max(500).optional(),
  priceMode: enumType(["fixed", "open", "product"]),
  productId: stringType().uuid().nullable().optional(),
  amountCents: numberType().int().positive().nullable().optional(),
  minAmountCents: numberType().int().positive().nullable().optional(),
  maxAmountCents: numberType().int().positive().nullable().optional(),
  feeMode: enumType(["absorb", "pass"]).optional(),
  bannerAssetId: stringType().uuid().nullable().optional(),
  primaryColor: stringType().optional(),
  accentColor: stringType().optional(),
  collectPayerName: booleanType().optional(),
  expiresAt: stringType().datetime().nullable().optional(),
  maxUses: numberType().int().nonnegative().nullable().optional()
};
const listarLinksFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("881b2a2efc8a50af63d2683e33fd3ffe308690911b5501b2db6819d370014b18"));
const getLinkFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(createSsrRpc("f74e8a781a8c97ca1146a6ee084720163c28abcccfc21f289320e01844312430"));
const criarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType(baseLinkInput)).handler(createSsrRpc("64ca29099268741c38de5585f88e08a26156a7bd4b36ebdf764a16a0343b4f2e"));
const atualizarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid(),
  ...baseLinkInput
})).handler(createSsrRpc("6b569789b2ebd4048e0089081f5e030af4315c9c170c715b8ced7c17b65c2d46"));
const pausarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(createSsrRpc("de512b2f96376203d5127f70135772ed84d29a98a7da75ac822e4a729625994c"));
const ativarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(createSsrRpc("183761a28585a9e6028f9452d66ad7f75f36bc04203b316d2320a2de639b0e81"));
const getCheckoutFn = createServerFn({
  method: "GET"
}).inputValidator(objectType({
  slug: stringType().min(1).max(64)
})).handler(createSsrRpc("1e3c2036e4cec817f81869e24c454ccdf0fca44bc07b28c7c7ebc76558aeec2c"));
const criarCheckoutCobrancaFn = createServerFn({
  method: "POST"
}).inputValidator(objectType({
  slug: stringType().min(1).max(64),
  payerName: stringType().max(120).optional(),
  amountCents: numberType().int().positive().optional(),
  couponCode: stringType().max(40).optional()
})).handler(createSsrRpc("a80873fe094ecee54394f014004efd10f78775a45406bbb271a018f271a41aa4"));
const getCheckoutStatusFn = createServerFn({
  method: "GET"
}).inputValidator(objectType({
  cobrancaId: stringType().uuid()
})).handler(createSsrRpc("2a00a9a9448e00c635d4a72b84f3303acbb9e537846bb77796cca9f1900cac55"));
export {
  getCheckoutStatusFn as a,
  ativarLinkFn as b,
  criarCheckoutCobrancaFn as c,
  criarLinkFn as d,
  atualizarLinkFn as e,
  getLinkFn as f,
  getCheckoutFn as g,
  listarLinksFn as l,
  pausarLinkFn as p
};
