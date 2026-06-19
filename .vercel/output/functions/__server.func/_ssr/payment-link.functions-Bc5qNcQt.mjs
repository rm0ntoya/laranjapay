import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { n as numberType, s as stringType, b as booleanType, e as enumType, o as objectType } from "../_libs/zod.mjs";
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
const listarLinksFn_createServerFn_handler = createServerRpc({
  id: "881b2a2efc8a50af63d2683e33fd3ffe308690911b5501b2db6819d370014b18",
  name: "listarLinksFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => listarLinksFn.__executeServer(opts));
const listarLinksFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(listarLinksFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    listarLinks
  } = await import("./payment-link-C4IGP6eC.mjs");
  return listarLinks(getDb(), context.userId);
});
const getLinkFn_createServerFn_handler = createServerRpc({
  id: "f74e8a781a8c97ca1146a6ee084720163c28abcccfc21f289320e01844312430",
  name: "getLinkFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => getLinkFn.__executeServer(opts));
const getLinkFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(getLinkFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getLinkById
  } = await import("./payment-link-C4IGP6eC.mjs");
  return getLinkById(getDb(), {
    userId: context.userId,
    id: data.id
  });
});
const criarLinkFn_createServerFn_handler = createServerRpc({
  id: "64ca29099268741c38de5585f88e08a26156a7bd4b36ebdf764a16a0343b4f2e",
  name: "criarLinkFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => criarLinkFn.__executeServer(opts));
const criarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType(baseLinkInput)).handler(criarLinkFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    criarLink
  } = await import("./payment-link-C4IGP6eC.mjs");
  return criarLink(getDb(), {
    userId: context.userId,
    ...data,
    expiresAt: data.expiresAt ? new Date(data.expiresAt) : null
  });
});
const atualizarLinkFn_createServerFn_handler = createServerRpc({
  id: "6b569789b2ebd4048e0089081f5e030af4315c9c170c715b8ced7c17b65c2d46",
  name: "atualizarLinkFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => atualizarLinkFn.__executeServer(opts));
const atualizarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid(),
  ...baseLinkInput
})).handler(atualizarLinkFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    atualizarLink
  } = await import("./payment-link-C4IGP6eC.mjs");
  return atualizarLink(getDb(), {
    userId: context.userId,
    ...data,
    expiresAt: data.expiresAt ? new Date(data.expiresAt) : data.expiresAt === null ? null : void 0
  });
});
const pausarLinkFn_createServerFn_handler = createServerRpc({
  id: "de512b2f96376203d5127f70135772ed84d29a98a7da75ac822e4a729625994c",
  name: "pausarLinkFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => pausarLinkFn.__executeServer(opts));
const pausarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(pausarLinkFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    pausarLink
  } = await import("./payment-link-C4IGP6eC.mjs");
  await pausarLink(getDb(), {
    userId: context.userId,
    id: data.id
  });
  return {
    ok: true
  };
});
const ativarLinkFn_createServerFn_handler = createServerRpc({
  id: "183761a28585a9e6028f9452d66ad7f75f36bc04203b316d2320a2de639b0e81",
  name: "ativarLinkFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => ativarLinkFn.__executeServer(opts));
const ativarLinkFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType().uuid()
})).handler(ativarLinkFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    ativarLink
  } = await import("./payment-link-C4IGP6eC.mjs");
  await ativarLink(getDb(), {
    userId: context.userId,
    id: data.id
  });
  return {
    ok: true
  };
});
const getCheckoutFn_createServerFn_handler = createServerRpc({
  id: "1e3c2036e4cec817f81869e24c454ccdf0fca44bc07b28c7c7ebc76558aeec2c",
  name: "getCheckoutFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => getCheckoutFn.__executeServer(opts));
const getCheckoutFn = createServerFn({
  method: "GET"
}).inputValidator(objectType({
  slug: stringType().min(1).max(64)
})).handler(getCheckoutFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getCheckoutView
  } = await import("./payment-link-C4IGP6eC.mjs");
  return getCheckoutView(getDb(), data.slug);
});
const criarCheckoutCobrancaFn_createServerFn_handler = createServerRpc({
  id: "a80873fe094ecee54394f014004efd10f78775a45406bbb271a018f271a41aa4",
  name: "criarCheckoutCobrancaFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => criarCheckoutCobrancaFn.__executeServer(opts));
const criarCheckoutCobrancaFn = createServerFn({
  method: "POST"
}).inputValidator(objectType({
  slug: stringType().min(1).max(64),
  payerName: stringType().max(120).optional(),
  amountCents: numberType().int().positive().optional(),
  couponCode: stringType().max(40).optional()
})).handler(criarCheckoutCobrancaFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    bspay
  } = await import("./instance-C4HzwDgI.mjs");
  const {
    criarCheckoutCobranca
  } = await import("./payment-link-C4IGP6eC.mjs");
  const {
    centsToReais
  } = await import("./money-BjVQQeBy.mjs");
  const r = await criarCheckoutCobranca(getDb(), bspay, {
    slug: data.slug,
    payerName: data.payerName,
    amountCents: data.amountCents,
    couponCode: data.couponCode,
    postbackUrl: `${process.env.APP_URL}/api/webhook/bspay`
  });
  return {
    cobrancaId: r.cobrancaId,
    qrCode: r.qrCode,
    valorExibicao: centsToReais(r.valorExibicaoCents)
  };
});
const getCheckoutStatusFn_createServerFn_handler = createServerRpc({
  id: "2a00a9a9448e00c635d4a72b84f3303acbb9e537846bb77796cca9f1900cac55",
  name: "getCheckoutStatusFn",
  filename: "src/lib/api/payment-link.functions.ts"
}, (opts) => getCheckoutStatusFn.__executeServer(opts));
const getCheckoutStatusFn = createServerFn({
  method: "GET"
}).inputValidator(objectType({
  cobrancaId: stringType().uuid()
})).handler(getCheckoutStatusFn_createServerFn_handler, async ({
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    getCheckoutStatus
  } = await import("./payment-link-C4IGP6eC.mjs");
  return getCheckoutStatus(getDb(), data.cobrancaId);
});
export {
  ativarLinkFn_createServerFn_handler,
  atualizarLinkFn_createServerFn_handler,
  criarCheckoutCobrancaFn_createServerFn_handler,
  criarLinkFn_createServerFn_handler,
  getCheckoutFn_createServerFn_handler,
  getCheckoutStatusFn_createServerFn_handler,
  getLinkFn_createServerFn_handler,
  listarLinksFn_createServerFn_handler,
  pausarLinkFn_createServerFn_handler
};
